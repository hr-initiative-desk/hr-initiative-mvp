"use client";

// The desk: paste notes, review proposals, approve onto the board.
// Guest mode runs on the local adapter (browser storage) with a "Viewing as" switch, so judges never need to sign in.
// Live mode runs on Convex as the signed-in Clerk user; the server enforces the sealed lane, this file only displays it.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy } from "@/ui/copy";
import { createLocalRepo } from "@/lib/data/local";
import type { Repo } from "@/lib/data/repo";
import { Conflict, type Item, type ItemEvent, type ItemStatus, type StoredProposal } from "@/lib/data/types";
import { DEMO_USERS, SEED_MEETING } from "@/lib/data/seed";
import type { ExtractResult } from "@/lib/ai/extract";
import type { Reader } from "@/lib/ai/select";
import { DESK_HANDOFF_KEY } from "@/lib/room/transcript";
import Greeting from "@/components/Greeting";
import DemoControls, { wantsDemo } from "@/components/DemoControls";
import type { DemoResult } from "@/lib/demo/load";
import ProposalCard, { type Edits } from "@/components/desk/ProposalCard";
import HandItem from "@/components/desk/HandItem";
import ItemHistory from "@/components/desk/ItemHistory";
import { btnPrimary, btnQuiet, chip } from "@/components/desk/ui";
import { handNotes, handProposal, type HandInput } from "@/lib/extraction/hand";

const DATA_KEY = "hrid-data-v1";
const META_KEY = "hrid-desk-v1";
type Meta = { workspaceId: string; shared: string[] };
type Who = "you" | "colleague";
type Notice = { tone: "ok" | "warn"; text: string } | null;

/** What the live (signed-in) desk needs beyond the Repo. */
export type LiveSource = {
  repo: Repo;
  me: { id: string; name: string };
  workspaceId: string;
  listMembers(): Promise<{ userId: string; name: string }[]>;
  myInvites(): Promise<{ itemId: string; from: string }[]>;
};

/** randomUUID is missing outside secure contexts (plain http on a phone) and in older Safari. */
const newKey = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

const safeStorage = () => {
  try { const t = "__hrid"; localStorage.setItem(t, t); localStorage.removeItem(t); return localStorage; } catch { return undefined; }
};

async function boot(): Promise<{ repo: Repo; meta: Meta }> {
  const storage = safeStorage();
  const repo = createLocalRepo({ storage, key: DATA_KEY });
  let meta: Meta | null = null;
  try { meta = JSON.parse(storage?.getItem(META_KEY) ?? "null"); } catch { meta = null; }
  if (meta) {
    try { await repo.listItems(DEMO_USERS.you.id, meta.workspaceId); return { repo, meta }; } catch { meta = null; }
  }
  const ws = await repo.createWorkspace(DEMO_USERS.you.id, "People team");
  await repo.addMember(DEMO_USERS.you.id, ws.id, DEMO_USERS.colleague.id);
  meta = { workspaceId: ws.id, shared: [] };
  storage?.setItem(META_KEY, JSON.stringify(meta));
  return { repo, meta };
}

const NEXT: Record<ItemStatus, { to: ItemStatus; label: string }[]> = {
  open: [{ to: "in_progress", label: copy.desk.start }],
  in_progress: [{ to: "done", label: copy.desk.finish }, { to: "open", label: copy.desk.reopen }],
  done: [{ to: "in_progress", label: copy.desk.reopen }],
};


export default function Desk({ live, guestBanner = false }: { live?: LiveSource; guestBanner?: boolean }) {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [who, setWho] = useState<Who>("you");
  const actor = live ? live.me : DEMO_USERS[who];
  const other = DEMO_USERS[who === "you" ? "colleague" : "you"];
  const [members, setMembers] = useState<{ userId: string; name: string }[]>([]);
  const [invites, setInvites] = useState<{ itemId: string; from: string }[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [shareTo, setShareTo] = useState<Record<string, string>>({});
  const nameOf = (id: string) => members.find((m) => m.userId === id)?.name ?? id;

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  // Which readers this server can use. Claude is the default; OpenAI shows only for signed-in users; the built-in reader is always there.
  const [readers, setReaders] = useState<Reader[]>(["local"]);
  const [reader, setReader] = useState<Reader>("local");
  // One action at a time per control: a double click or a slow network never sends the same change twice.
  const [pending, setPending] = useState<Set<string>>(new Set());
  const inFlight = useRef<Set<string>>(new Set());
  // One key per set of notes, so a retried read after a dropped response reuses the first meeting (R11).
  const readKey = useRef<{ sig: string; key: string } | null>(null);
  const [notice, setNotice] = useState<Notice>(null);

  const [proposals, setProposals] = useState<StoredProposal[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lastEvent, setLastEvent] = useState<Record<string, ItemEvent | undefined>>({});
  const [history, setHistory] = useState<Record<string, ItemEvent[]>>({});
  const [showHistory, setShowHistory] = useState<Set<string>>(new Set());
  const [outage, setOutage] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  const [shareable, setShareable] = useState(0);
  const liveRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let alive = true;
    if (live) {
      // Deferred so the first render never sets state synchronously inside the effect.
      queueMicrotask(() => { if (alive) { setRepo(live.repo); setMeta({ workspaceId: live.workspaceId, shared: [] }); } });
    } else {
      boot().then(({ repo, meta }) => { if (alive) { setRepo(repo); setMeta(meta); } });
    }
    return () => { alive = false; };
  }, [live]);

  type Snap = { ps: StoredProposal[]; is: Item[]; evs: Record<string, ItemEvent | undefined>; all: Record<string, ItemEvent[]>; sh: number; inv: Set<string>; mem: { userId: string; name: string }[]; pend: { itemId: string; from: string }[] };
  const load = useCallback(async (): Promise<Snap | null> => {
    if (!repo || !meta) return null;
    const [ps, is, sh] = await Promise.all([
      repo.listProposals(actor.id, meta.workspaceId, { status: "open" }),
      repo.listItems(actor.id, meta.workspaceId),
      repo.boardShareable(actor.id, meta.workspaceId),
    ]);
    const evs: Record<string, ItemEvent | undefined> = {};
    const all: Record<string, ItemEvent[]> = {};
    const inv = new Set<string>();
    for (const i of is) {
      const list = await repo.listEvents(actor.id, i.id);
      all[i.id] = list;
      evs[i.id] = [...list].reverse().find((e) => e.action !== "created" && e.action !== "invited");
      if (list.some((e) => e.action === "invited")) inv.add(i.id);
    }
    const [mem, pend] = live ? await Promise.all([live.listMembers(), live.myInvites()]) : [[], []];
    return { ps, is, evs, all, sh: sh.length, inv, mem, pend };
  }, [repo, meta, actor.id, live]);
  const apply = useCallback((s: Snap | null) => {
    if (!s) return;
    setProposals(s.ps); setItems(s.is); setLastEvent(s.evs); setHistory(s.all); setShareable(s.sh); setInvited(s.inv); setMembers(s.mem); setInvites(s.pend);
  }, []);
  const refresh = async () => apply(await load());

  useEffect(() => {
    let alive = true;
    const tick = () => load().then((s) => { if (alive) apply(s); }).catch(() => { /* next tick retries */ });
    tick();
    // Live mode: pick up teammates' changes. Guest mode is single-browser, so no polling.
    const timer = live ? setInterval(tick, 5000) : null;
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, [load, apply, live]);

  useEffect(() => {
    let alive = true;
    fetch("/api/extract").then((r) => r.json()).then((j: { readers?: Reader[] }) => {
      if (!alive) return;
      const have = (j.readers ?? []).filter((r) => r === "claude" || (r === "openai" && live));
      const list: Reader[] = [...have, "local"];
      setReaders(list);
      setReader(list[0]);
    }).catch(() => { /* keep the built-in reader */ });
    return () => { alive = false; };
  }, [live]);

  // Notes sent from the room arrive once, prefilled, for the person to read and approve as usual.
  useEffect(() => {
    let handed: string | null = null;
    try { handed = sessionStorage.getItem(DESK_HANDOFF_KEY); sessionStorage.removeItem(DESK_HANDOFF_KEY); } catch { handed = null; }
    if (!handed) return;
    const text = handed;
    queueMicrotask(() => { setNotes(text); setTitle(copy.room.deskTitle); setDate(new Date().toISOString().slice(0, 10)); setNotice({ tone: "ok", text: copy.desk.fromRoom }); });
  }, []);

  const saveMeta = (m: Meta) => { setMeta(m); try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* demo only */ } };
  const say = (n: Notice) => setNotice(n);

  async function readNotes() {
    if (!repo || !meta || inFlight.current.has("read")) return;
    inFlight.current.add("read");
    setBusy(true); say(null);
    try {
      const sig = JSON.stringify([notes, title, date]);
      if (!readKey.current || readKey.current.sig !== sig) readKey.current = { sig, key: newKey() };
      const clientKey = readKey.current.key;
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notes, reader, simulate: outage ? "outage" : undefined, meetingDate: date || null, knownPeople: live ? members.map((m) => m.name) : [DEMO_USERS.you.name, DEMO_USERS.colleague.name] }),
      });
      const out = (await res.json()) as ExtractResult & { reader?: Reader; requested?: Reader; fellBack?: boolean };
      if (!out.ok) {
        if (out.code === "no_answer") setHandOpen(true);
        say({ tone: "warn", text: outage ? copy.desk.outageNotice : out.message });
        return;
      }
      const meeting = await repo.saveMeeting(actor.id, meta.workspaceId, { title: title || out.meeting.title || copy.regions.paste.title, notes, meetingDate: date || null, clientKey });
      await repo.saveProposals(actor.id, meeting.id, out.proposals);
      const by = out.reader === "claude" ? copy.desk.readerClaude : out.reader === "openai" ? copy.desk.readerOpenai : copy.ai.localMode;
      const from = out.requested === "openai" ? "OpenAI" : "Claude";
      readKey.current = null; // saved: the next press is a new reading
      say(out.fellBack && out.requested !== "local"
        ? { tone: "warn", text: `${copy.desk.found(out.proposals.length)} ${copy.desk.fellBack(from)}` }
        : { tone: "ok", text: `${copy.desk.found(out.proposals.length)} ${by}` });
      await refresh();
    } catch {
      say({ tone: "warn", text: copy.desk.networkError });
    } finally { setBusy(false); inFlight.current.delete("read"); }
  }

  async function act(fn: () => Promise<unknown>, ok?: string, lock?: string) {
    if (lock) {
      if (inFlight.current.has(lock)) return;
      inFlight.current.add(lock); setPending(new Set(inFlight.current));
    }
    try { await fn(); if (ok) say({ tone: "ok", text: ok }); }
    catch (e) { say({ tone: "warn", text: e instanceof Conflict ? copy.desk.conflict : e instanceof Error ? e.message : String(e) }); }
    finally {
      // Release only after the board shows the new state, so a fast second click never sends a stale expected status.
      await refresh().catch(() => { /* next poll retries */ });
      if (lock) { inFlight.current.delete(lock); setPending(new Set(inFlight.current)); }
    }
  }

  // Demo data is loaded as the guest "you" (Sam), or as the signed-in user, so the sealed card belongs to the loader.
  const demoActor = live ? live.me.id : DEMO_USERS.you.id;
  const [autoDemo] = useState(() => !live && typeof window !== "undefined" && wantsDemo());
  const demoDone = async (r: DemoResult | null, error?: string) => {
    if (r) { if (!live) setWho("you"); say({ tone: "ok", text: copy.demo.loaded(r.approved, r.waiting) }); }
    else say({ tone: "warn", text: error ?? copy.demo.failed });
    await refresh().catch(() => { /* next poll retries */ });
  };
  async function addHand(h: HandInput): Promise<boolean> {
    if (!repo || !meta || inFlight.current.has("hand")) return false;
    inFlight.current.add("hand"); setBusy(true);
    try {
      const proposal = handProposal(h);
      const meeting = await repo.saveMeeting(actor.id, meta.workspaceId, { title: proposal.title, notes: handNotes(h), meetingDate: null, clientKey: newKey() });
      await repo.saveProposals(actor.id, meeting.id, [proposal]);
      say({ tone: "ok", text: copy.hand.added });
      await refresh();
      return true;
    } catch (e) {
      say({ tone: "warn", text: e instanceof Error ? e.message : String(e) });
      return false;
    } finally { setBusy(false); inFlight.current.delete("hand"); }
  }

  async function approveAll() {
    const standard = proposals.filter((p) => p.data.sensitivity.level !== "sealed");
    if (!repo || !standard.length) return;
    await act(async () => {
      for (const p of standard) await repo.acceptProposal(actor.id, p.id);
    }, copy.desk.approvedMany(standard.length), "approve-all");
  }

  const nameOfActor = (id: string) => live ? nameOf(id) : (Object.values(DEMO_USERS).find((u) => u.id === id)?.name ?? id);

  async function reset() {
    try { localStorage.removeItem(DATA_KEY); localStorage.removeItem(META_KEY); } catch { /* demo only */ }
    const b = await boot();
    setRepo(b.repo); setMeta(b.meta); setWho("you"); setNotes(""); setTitle(""); setDate(""); say(null);
  }

  const pendingShares = useMemo(
    () => live
      ? invites.filter((v) => !items.some((i) => i.id === v.itemId)).map((v) => v.itemId)
      : (who === "colleague" && meta ? meta.shared.filter((id) => !items.some((i) => i.id === id)) : []),
    [live, invites, who, meta, items],
  );
  const viewerIsColleague = !live && who === "colleague";

  const lanes: { key: ItemStatus | "sealed"; name: string }[] = [
    { key: "open", name: copy.lanes.open },
    { key: "in_progress", name: copy.lanes.inProgress },
    { key: "done", name: copy.lanes.done },
    { key: "sealed", name: copy.lanes.sealed },
  ];
  const inLane = (k: ItemStatus | "sealed") => items.filter((i) => (k === "sealed" ? i.sealed : !i.sealed && i.status === k));

  return (
    <>
      <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6">
        <Greeting name={live ? live.me.name : null} context={live ? copy.greeting.teamDesk : copy.greeting.guestDesk} />
      </div>
      {guestBanner ? (
        <p className="mx-auto mt-4 w-full max-w-7xl rounded-lg border border-line bg-raised px-4 py-2 text-sm text-muted sm:px-6">{copy.desk.guestBanner}</p>
      ) : null}
      {live ? (
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
          <p className="text-sm text-muted">{copy.desk.liveAs(live.me.name)}</p>
          <p className="text-xs text-muted">{copy.desk.liveData}</p>
        </div>
      ) : (
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6">
        <div role="radiogroup" aria-label={copy.desk.viewingAs} className="relative inline-flex items-center gap-1 rounded-lg border border-line bg-raised p-1">
          <span className="px-2 text-xs text-muted">{copy.desk.viewingAs}</span>
          {(["you", "colleague"] as const).map((w) => (
            <button
              key={w}
              role="radio"
              aria-checked={who === w}
              onClick={() => { setWho(w); say(null); }}
              className={`min-h-8 rounded-md border px-3 text-sm transition-colors ${who === w ? "border-laurel bg-laurel-soft text-ink" : "border-transparent text-muted hover:text-ink"}`}
            >
              {DEMO_USERS[w].name.split(" ")[0]} <span className="text-xs text-muted">({w === "you" ? copy.desk.you : copy.desk.colleague})</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <p className="hidden text-xs text-muted md:block">{copy.desk.localData}</p>
          <DemoControls repo={repo} actor={demoActor} workspaceId={meta?.workspaceId ?? null} onDone={demoDone} autoLoad={autoDemo} />
          <button className={btnQuiet} onClick={reset}>{copy.desk.reset}</button>
        </div>
      </div>
      )}

      <p ref={liveRef} role="status" aria-live="polite" className="mx-auto w-full max-w-7xl px-4 sm:px-6">
        {notice ? (
          <span className={`mt-3 block rounded-lg border px-3 py-2 text-sm ${notice.tone === "ok" ? "border-laurel bg-laurel-soft text-ink" : "border-porphyry bg-porphyry-soft text-ink"}`}>{notice.text}</span>
        ) : null}
      </p>

      <main id="main" className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]">
        {/* Paste */}
        <section aria-labelledby="region-paste" className="min-w-0 rounded-xl border border-line bg-raised p-4">
          <h2 id="region-paste" className="font-display text-lg font-semibold text-ink">{copy.regions.paste.title}</h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            <label className="grid gap-1 text-sm text-muted">
              {copy.desk.meetingTitle}
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="min-h-9 rounded-lg border border-line bg-surface px-3 text-ink" />
            </label>
            <label className="grid gap-1 text-sm text-muted">
              {copy.desk.meetingDate}
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="min-h-9 rounded-lg border border-line bg-surface px-3 text-ink" />
            </label>
          </div>
          <label className="mt-3 grid gap-1 text-sm text-muted">
            {copy.desk.notesLabel}
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={12}
              placeholder={copy.desk.notesPlaceholder}
              className="min-h-48 rounded-lg border border-line bg-surface p-3 font-sans text-sm leading-relaxed text-ink"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-2 text-sm text-muted">
              {copy.desk.readerLabel}
              <select value={reader} onChange={(e) => setReader(e.target.value as Reader)} disabled={busy} className="min-h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
                {readers.map((r) => <option key={r} value={r}>{copy.desk.readerNames[r]}</option>)}
              </select>
            </label>
            <button className={btnPrimary} disabled={busy || !notes.trim() || !repo} onClick={readNotes}>{busy ? copy.desk.reading : copy.desk.read}</button>
            <button className={btnQuiet} onClick={() => { setNotes(SEED_MEETING.notes); setTitle(SEED_MEETING.title); setDate(SEED_MEETING.meetingDate); }}>{copy.desk.loadSample}</button>
          </div>
          {!live && reader === "claude" ? <p className="mt-2 text-xs text-muted">{copy.desk.guestReaderNote}</p> : null}
          <label className="mt-3 inline-flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={outage} onChange={(e) => setOutage(e.target.checked)} className="size-4 accent-[var(--laurel)]" />
            {copy.desk.simulateOutage}
          </label>
          <HandItem open={handOpen} onToggle={setHandOpen} onAdd={addHand} busy={busy} />
        </section>

        {/* Review */}
        <section aria-labelledby="region-review" className="min-w-0 rounded-xl border border-line bg-raised p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="region-review" className="font-display text-lg font-semibold text-ink">{copy.regions.review.title}</h2>
            {proposals.filter((p) => p.data.sensitivity.level !== "sealed").length > 1 ? (
              <button className={btnQuiet} disabled={pending.has("approve-all")} onClick={approveAll} title={copy.desk.approveAllNote}>
                {copy.desk.approveAll(proposals.filter((p) => p.data.sensitivity.level !== "sealed").length)}
              </button>
            ) : null}
          </div>
          {proposals.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line bg-stone p-4 text-sm text-muted">
              {viewerIsColleague ? copy.desk.colleagueProposals : copy.regions.review.empty}
            </p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {proposals.map((p) => (
                <ProposalCard
                  key={p.id}
                  p={p}
                  busy={pending.has(`p:${p.id}`) || pending.has("approve-all")}
                  onApprove={(edits?: Edits) => act(() => repo!.acceptProposal(actor.id, p.id, edits), copy.desk.approvedToast, `p:${p.id}`)}
                  onReject={() => act(() => repo!.rejectProposal(actor.id, p.id), copy.desk.rejectedToast, `p:${p.id}`)}
                />
              ))}
            </ul>
          )}
        </section>

        {/* Board */}
        <section aria-labelledby="region-board" className="min-w-0 rounded-xl border border-line bg-raised p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="region-board" className="font-display text-lg font-semibold text-ink">{copy.regions.board.title}</h2>
            <p className="text-xs text-muted">{copy.desk.shareable(shareable)}</p>
          </div>
          {items.length === 0 && proposals.length === 0 && !viewerIsColleague ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-stone p-3">
              <p className="min-w-0 flex-1 text-sm text-muted">{copy.demo.emptyHint}</p>
              <DemoControls repo={repo} actor={demoActor} workspaceId={meta?.workspaceId ?? null} onDone={demoDone} primary />
            </div>
          ) : null}
          {pendingShares.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-porphyry bg-porphyry-soft p-3 text-sm text-ink">
              {pendingShares.map((id) => {
                const from = invites.find((v) => v.itemId === id)?.from;
                return (
                  <button key={id} className={btnQuiet} onClick={() => act(() => repo!.acceptInvite(actor.id, id))}>
                    {live && from ? copy.desk.acceptInviteFrom(nameOf(from)) : copy.desk.acceptInvite}
                  </button>
                );
              })}
            </div>
          ) : null}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {lanes.map((lane) => {
              const list = inLane(lane.key);
              const sealedLane = lane.key === "sealed";
              return (
                <div key={lane.key} className={`min-w-0 rounded-xl border p-3 ${sealedLane ? "border-porphyry bg-porphyry-soft" : "border-line bg-stone"}`}>
                  <h3 className={`text-sm font-semibold ${sealedLane ? "text-porphyry" : "text-ink"}`}>
                    {lane.name} <span className="font-normal text-muted">{list.length}</span>
                  </h3>
                  {sealedLane ? <p className="mt-1 text-xs text-muted">{viewerIsColleague ? copy.desk.sealedHiddenNote : copy.lanes.sealedNote}</p> : null}
                  {list.length === 0 ? (
                    <p className="mt-3 rounded-lg border border-dashed border-line p-3 text-xs text-muted">{copy.desk.nothingInLane}</p>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {list.map((i) => {
                        const mine = i.createdBy === actor.id;
                        const shared = live ? invited.has(i.id) : meta?.shared.includes(i.id);
                        const others = members.filter((m) => m.userId !== actor.id);
                        const ev = lastEvent[i.id];
                        return (
                          <li key={i.id} className="rounded-xl border border-line bg-surface p-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className={`${chip} border-line bg-raised text-muted`}>{copy.functions[i.hrFunction as keyof typeof copy.functions] ?? i.hrFunction}</span>
                              {i.sealed ? <span className={`${chip} border-porphyry text-porphyry`}>{copy.lanes[i.status === "in_progress" ? "inProgress" : i.status]}</span> : null}
                            </div>
                            <p className="mt-1.5 text-sm font-medium text-ink">{i.title}</p>
                            <p className="mt-1 text-xs text-muted">{i.ownerName ?? copy.desk.noOwner} · {i.dueDate ?? copy.desk.noDue}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {NEXT[i.status].map((n) => (
                                <button key={n.to} className={`${btnQuiet} min-h-8 px-2 text-xs`} disabled={pending.has(`i:${i.id}`)} onClick={() => act(() => repo!.moveItem(actor.id, i.id, n.to, { expected: i.status }), undefined, `i:${i.id}`)}>{n.label}</button>
                              ))}
                              {mine ? (
                                <button className={`${btnQuiet} min-h-8 px-2 text-xs`} disabled={pending.has(`i:${i.id}`)} onClick={() => act(() => repo!.setSealed(actor.id, i.id, !i.sealed), undefined, `i:${i.id}`)}>{i.sealed ? copy.desk.unseal : copy.desk.seal}</button>
                              ) : null}
                              {mine && i.sealed && live ? (
                                <span className="inline-flex items-center gap-1">
                                  {shared ? <span className={`${chip} border-line text-muted`}>{copy.desk.sharedChip}</span> : null}
                                  {others.length ? (
                                    <>
                                      <label className="sr-only" htmlFor={`share-${i.id}`}>{copy.desk.shareWith}</label>
                                      <select
                                        id={`share-${i.id}`}
                                        value={shareTo[i.id] ?? ""}
                                        onChange={(e) => setShareTo({ ...shareTo, [i.id]: e.target.value })}
                                        className="min-h-8 rounded-lg border border-line bg-surface px-2 text-xs text-ink"
                                      >
                                        <option value="">{copy.desk.shareWith}</option>
                                        {others.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                                      </select>
                                      <button
                                        className={`${btnQuiet} min-h-8 px-2 text-xs`}
                                        disabled={!shareTo[i.id]}
                                        onClick={() => act(() => repo!.inviteToItem(actor.id, i.id, shareTo[i.id]), copy.desk.sharedToast(nameOf(shareTo[i.id])))}
                                      >{copy.desk.share}</button>
                                    </>
                                  ) : <span className="text-xs text-muted">{copy.desk.noTeammates}</span>}
                                </span>
                              ) : null}
                              {mine && i.sealed && !live ? (
                                shared ? <span className={`${chip} border-line text-muted`}>{copy.desk.invited(other.name.split(" ")[0])}</span> : (
                                  <button className={`${btnQuiet} min-h-8 px-2 text-xs`} onClick={() => act(async () => {
                                    await repo!.inviteToItem(actor.id, i.id, other.id);
                                    if (meta) saveMeta({ ...meta, shared: [...meta.shared, i.id] });
                                  })}>{copy.desk.invite(other.name.split(" ")[0])}</button>
                                )
                              ) : null}
                              {history[i.id]?.length ? (
                                <button className={`${btnQuiet} min-h-8 px-2 text-xs`} aria-expanded={showHistory.has(i.id)} onClick={() => { const n = new Set(showHistory); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); setShowHistory(n); }}>
                                  {showHistory.has(i.id) ? copy.desk.hideHistory : copy.desk.history}
                                </button>
                              ) : null}
                              {ev ? (
                                <button className={`${btnQuiet} min-h-8 px-2 text-xs`} disabled={pending.has(`i:${i.id}`)} onClick={() => act(() => repo!.undoEvent(actor.id, ev.id), undefined, `i:${i.id}`)}>{copy.desk.undo}</button>
                              ) : null}
                            </div>
                            {showHistory.has(i.id) && history[i.id] ? <ItemHistory events={history[i.id]} nameOf={nameOfActor} /> : null}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </>
  );
}
