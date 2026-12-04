"use client";

// The desk: paste notes, review proposals, approve onto the board. Runs on the local adapter (browser storage) until the backend lands.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy } from "@/ui/copy";
import { createLocalRepo } from "@/lib/data/local";
import type { Repo } from "@/lib/data/repo";
import type { Item, ItemEvent, ItemStatus, StoredProposal } from "@/lib/data/types";
import { DEMO_USERS, SEED_MEETING } from "@/lib/data/seed";
import type { ExtractResult } from "@/lib/ai/extract";

const DATA_KEY = "hrid-data-v1";
const META_KEY = "hrid-desk-v1";
type Meta = { workspaceId: string; shared: string[] };
type Who = "you" | "colleague";
type Notice = { tone: "ok" | "warn"; text: string } | null;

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

const chip = "inline-flex items-center rounded-[2px] border px-1.5 py-0.5 text-xs leading-tight";
const btn = "inline-flex min-h-9 items-center justify-center rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel disabled:opacity-50";
const btnPrimary = `${btn} border-laurel bg-laurel text-surface hover:opacity-90`;
const btnQuiet = `${btn} border-line bg-raised text-ink hover:bg-stone`;

export default function Desk() {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [who, setWho] = useState<Who>("you");
  const actor = DEMO_USERS[who];
  const other = DEMO_USERS[who === "you" ? "colleague" : "you"];

  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const [proposals, setProposals] = useState<StoredProposal[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [lastEvent, setLastEvent] = useState<Record<string, ItemEvent | undefined>>({});
  const [shareable, setShareable] = useState(0);
  const liveRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let alive = true;
    boot().then(({ repo, meta }) => { if (alive) { setRepo(repo); setMeta(meta); } });
    return () => { alive = false; };
  }, []);

  type Snap = { ps: StoredProposal[]; is: Item[]; evs: Record<string, ItemEvent | undefined>; sh: number };
  const load = useCallback(async (): Promise<Snap | null> => {
    if (!repo || !meta) return null;
    const [ps, is, sh] = await Promise.all([
      repo.listProposals(actor.id, meta.workspaceId, { status: "open" }),
      repo.listItems(actor.id, meta.workspaceId),
      repo.boardShareable(actor.id, meta.workspaceId),
    ]);
    const evs: Record<string, ItemEvent | undefined> = {};
    for (const i of is) {
      const list = await repo.listEvents(actor.id, i.id);
      evs[i.id] = [...list].reverse().find((e) => e.action !== "created" && e.action !== "invited");
    }
    return { ps, is, evs, sh: sh.length };
  }, [repo, meta, actor.id]);
  const apply = useCallback((s: Snap | null) => { if (!s) return; setProposals(s.ps); setItems(s.is); setLastEvent(s.evs); setShareable(s.sh); }, []);
  const refresh = async () => apply(await load());

  useEffect(() => {
    let alive = true;
    load().then((s) => { if (alive) apply(s); });
    return () => { alive = false; };
  }, [load, apply]);

  const saveMeta = (m: Meta) => { setMeta(m); try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* demo only */ } };
  const say = (n: Notice) => setNotice(n);

  async function readNotes() {
    if (!repo || !meta) return;
    setBusy(true); say(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notes, meetingDate: date || null, knownPeople: [DEMO_USERS.you.name, DEMO_USERS.colleague.name] }),
      });
      const out = (await res.json()) as ExtractResult & { reader?: "claude" | "local" };
      if (!out.ok) { say({ tone: "warn", text: out.message }); return; }
      const meeting = await repo.saveMeeting(actor.id, meta.workspaceId, { title: title || out.meeting.title || copy.regions.paste.title, notes, meetingDate: date || null });
      await repo.saveProposals(actor.id, meeting.id, out.proposals);
      const reader = out.reader === "claude" ? copy.desk.readerClaude : copy.ai.localMode;
      say({ tone: "ok", text: `${copy.desk.found(out.proposals.length)} ${reader}` });
      await refresh();
    } catch {
      say({ tone: "warn", text: copy.desk.networkError });
    } finally { setBusy(false); }
  }

  async function act(fn: () => Promise<unknown>, ok?: string) {
    try { await fn(); if (ok) say({ tone: "ok", text: ok }); } catch (e) { say({ tone: "warn", text: e instanceof Error ? e.message : String(e) }); }
    await refresh();
  }

  async function reset() {
    try { localStorage.removeItem(DATA_KEY); localStorage.removeItem(META_KEY); } catch { /* demo only */ }
    const b = await boot();
    setRepo(b.repo); setMeta(b.meta); setWho("you"); setNotes(""); setTitle(""); setDate(""); say(null);
  }

  const pendingShares = useMemo(
    () => (who === "colleague" && meta ? meta.shared.filter((id) => !items.some((i) => i.id === id)) : []),
    [who, meta, items],
  );

  const lanes: { key: ItemStatus | "sealed"; name: string }[] = [
    { key: "open", name: copy.lanes.open },
    { key: "in_progress", name: copy.lanes.inProgress },
    { key: "done", name: copy.lanes.done },
    { key: "sealed", name: copy.lanes.sealed },
  ];
  const inLane = (k: ItemStatus | "sealed") => items.filter((i) => (k === "sealed" ? i.sealed : !i.sealed && i.status === k));

  return (
    <>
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
          <button className={btnQuiet} onClick={reset}>{copy.desk.reset}</button>
        </div>
      </div>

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
            <button className={btnPrimary} disabled={busy || !notes.trim() || !repo} onClick={readNotes}>{busy ? copy.desk.reading : copy.desk.read}</button>
            <button className={btnQuiet} onClick={() => { setNotes(SEED_MEETING.notes); setTitle(SEED_MEETING.title); setDate(SEED_MEETING.meetingDate); }}>{copy.desk.loadSample}</button>
          </div>
        </section>

        {/* Review */}
        <section aria-labelledby="region-review" className="min-w-0 rounded-xl border border-line bg-raised p-4">
          <h2 id="region-review" className="font-display text-lg font-semibold text-ink">{copy.regions.review.title}</h2>
          {proposals.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-line bg-stone p-4 text-sm text-muted">
              {who === "colleague" ? copy.desk.colleagueProposals : copy.regions.review.empty}
            </p>
          ) : (
            <ul className="mt-3 grid gap-3">
              {proposals.map((p) => {
                const d = p.data;
                const sealed = d.sensitivity.level === "sealed";
                return (
                  <li key={p.id} className={`rounded-xl border p-3 ${sealed ? "border-porphyry bg-porphyry-soft" : "border-line bg-surface"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`${chip} border-line bg-raised text-muted`}>{copy.functions[d.hr_function]}</span>
                      {sealed ? <span className={`${chip} border-porphyry text-porphyry`}>{copy.desk.sealedBadge}</span> : null}
                    </div>
                    <h3 className="mt-2 text-sm font-semibold text-ink">{d.title}</h3>
                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                      <dt className="text-muted">{copy.desk.owner}</dt><dd className="text-ink">{d.owner.name ?? copy.desk.noOwner}</dd>
                      <dt className="text-muted">{copy.desk.due}</dt><dd className="text-ink">{d.due.date ?? d.due.raw ?? copy.desk.noDue}</dd>
                    </dl>
                    <blockquote className="mt-2 rounded-lg border border-line bg-raised px-2.5 py-2 text-xs text-muted">
                      <span className="sr-only">{copy.desk.quote}: </span>{d.source_quote}
                    </blockquote>
                    {p.data.flags.length ? (
                      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Checks">
                        {p.data.flags.map((f) => <li key={f} className={`${chip} border-line bg-stone text-muted`}>{copy.flags[f]}</li>)}
                      </ul>
                    ) : null}
                    <div className="mt-3 flex gap-2">
                      <button className={btnPrimary} onClick={() => act(() => repo!.acceptProposal(actor.id, p.id), copy.desk.approvedToast)}>{copy.desk.approve}</button>
                      <button className={btnQuiet} onClick={() => act(() => repo!.rejectProposal(actor.id, p.id), copy.desk.rejectedToast)}>{copy.desk.reject}</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Board */}
        <section aria-labelledby="region-board" className="min-w-0 rounded-xl border border-line bg-raised p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="region-board" className="font-display text-lg font-semibold text-ink">{copy.regions.board.title}</h2>
            <p className="text-xs text-muted">{copy.desk.shareable(shareable)}</p>
          </div>
          {pendingShares.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-porphyry bg-porphyry-soft p-3 text-sm text-ink">
              {pendingShares.map((id) => (
                <button key={id} className={btnQuiet} onClick={() => act(() => repo!.acceptInvite(actor.id, id))}>{copy.desk.acceptInvite}</button>
              ))}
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
                  {sealedLane ? <p className="mt-1 text-xs text-muted">{who === "colleague" ? copy.desk.sealedHiddenNote : copy.lanes.sealedNote}</p> : null}
                  {list.length === 0 ? (
                    <p className="mt-3 rounded-lg border border-dashed border-line p-3 text-xs text-muted">{copy.desk.nothingInLane}</p>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {list.map((i) => {
                        const mine = i.createdBy === actor.id;
                        const shared = meta?.shared.includes(i.id);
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
                                <button key={n.to} className={`${btnQuiet} min-h-8 px-2 text-xs`} onClick={() => act(() => repo!.moveItem(actor.id, i.id, n.to))}>{n.label}</button>
                              ))}
                              {mine ? (
                                <button className={`${btnQuiet} min-h-8 px-2 text-xs`} onClick={() => act(() => repo!.setSealed(actor.id, i.id, !i.sealed))}>{i.sealed ? copy.desk.unseal : copy.desk.seal}</button>
                              ) : null}
                              {mine && i.sealed ? (
                                shared ? <span className={`${chip} border-line text-muted`}>{copy.desk.invited(other.name.split(" ")[0])}</span> : (
                                  <button className={`${btnQuiet} min-h-8 px-2 text-xs`} onClick={() => act(async () => {
                                    await repo!.inviteToItem(actor.id, i.id, other.id);
                                    if (meta) saveMeta({ ...meta, shared: [...meta.shared, i.id] });
                                  })}>{copy.desk.invite(other.name.split(" ")[0])}</button>
                                )
                              ) : null}
                              {ev ? (
                                <button className={`${btnQuiet} min-h-8 px-2 text-xs`} onClick={() => act(() => repo!.undoEvent(actor.id, ev.id))}>{copy.desk.undo}</button>
                              ) : null}
                            </div>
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
