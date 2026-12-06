"use client";

// The follow-up agent: finds late and soon due commitments on the shareable board, drafts a kind nudge to each card's owner, and holds
// every draft in a "for your yes" queue. Nothing is sent from here: a person approves a draft, then copies it or opens it in their own
// mail app. The overnight desk runs the same pass once a day on the first visit and lists what changed. Rules: src/lib/followups/rules.ts.
import { aiHeaders } from "@/lib/ai/modelPrefs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ClipboardCopy, Clock, Mail, MailCheck, MoonStar, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import {
  touchesSensitive, changesSince, decisionKey, draftNudge, mailtoHref, nudgeable, pickFollowups, shouldPrep, snapshot, toFollow,
  CHANNELS, TONES, type Change, type Channel, type Decision, type Draft, type FollowCard, type Snap, type Tone,
} from "@/lib/followups/rules";
import { isMine } from "@/lib/people/mine";
import { mine as mineCopy } from "@/ui/copy/mine";
import type { Item } from "@/lib/data/types";
import { Button, Chip, Panel, RunWhile } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { followups as c } from "@/ui/copy/followups";
import { usageOf } from "@/lib/ai/usage";

export const FOLLOWUPS_EVENT = "hrid:followups";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const time = (at: string) => new Date(at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/* ---------- What this person keeps in this browser, per desk ---------- */
type Kept = {
  on: boolean; tone: Tone; channel: Channel;
  preppedOn: string | null; preppedAt: string | null; snap: Snap | null; snapDay: string | null; changes: Change[]; first: boolean;
  decisions: Record<string, Decision>;
  /** The exact words a person approved, so a later tone switch, AI rewrite or reload never changes what they said yes to. */
  frozen: Record<string, { subject: string; text: string; channel: Channel }>;
};
const FRESH: Kept = { on: true, tone: "warm", channel: "email", preppedOn: null, preppedAt: null, snap: null, snapDay: null, changes: [], first: true, decisions: {}, frozen: {} };
const keyOf = (scope: string) => `hrid-followups-v1:${scope}`;
function load(scope: string): Kept {
  try {
    const v = JSON.parse(localStorage.getItem(keyOf(scope)) ?? "null");
    if (!v || typeof v !== "object") return FRESH;
    return {
      ...FRESH, ...v,
      tone: TONES.includes(v.tone) ? v.tone : "warm", channel: CHANNELS.includes(v.channel) ? v.channel : "email", on: v.on !== false,
      decisions: v.decisions && typeof v.decisions === "object" ? v.decisions : {}, frozen: v.frozen && typeof v.frozen === "object" ? v.frozen : {}, changes: Array.isArray(v.changes) ? v.changes.slice(0, 8) : [],
    };
  } catch { return FRESH; }
}
function save(scope: string, k: Kept) {
  // Only the newest 80 decisions are kept, so the store stays small.
  const decisions = Object.fromEntries(Object.entries(k.decisions).slice(-80));
  const frozen = Object.fromEntries(Object.entries(k.frozen).filter(([key]) => key in decisions));
  try { localStorage.setItem(keyOf(scope), JSON.stringify({ ...k, decisions, frozen })); } catch { /* private mode: the queue still works for this visit */ }
}

/* ---------- Small shared pieces ---------- */
export function Toggle<T extends string>({ label, value, options, names, onChange, disabled }: { label: string; value: T; options: readonly T[]; names: Record<T, string>; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <span className="text-sm font-medium text-muted">{label}</span>
      <span className="inline-flex gap-1">
        {options.map((o) => <Button key={o} size="sm" aria-pressed={value === o} disabled={disabled} onClick={() => onChange(o)}>{names[o]}</Button>)}
      </span>
    </div>
  );
}
const dueChip = (f: FollowCard) => f.days < 0 ? <Chip tone="danger" icon={Clock}>{c.overdue(-f.days)}</Chip> : <Chip tone="warn" icon={Clock}>{f.days === 0 ? c.dueToday : c.dueIn(f.days)}</Chip>;

/** Copy and open in mail: the only ways a draft leaves the desk, each a person's own click. */
export function SendButtons({ d, onSent }: { d: Draft; onSent?: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = d.channel === "email" ? `${d.subject}\n\n${d.text}` : d.text;
  return (
    <>
      <Button size="sm" icon={ClipboardCopy} aria-label={c.copyFor(d.to)} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked */ } }}>{c.copy}</Button>
      {d.channel === "email" ? (
        <a href={mailtoHref(d)} aria-label={c.mailFor(d.to)} title={c.mailNote} onClick={() => onSent?.()}
          className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
          <Mail size={16} aria-hidden />{c.mail}
        </a>
      ) : null}
      <span role="status">{copied ? <Chip tone="ok" icon={Check}>{c.copied}</Chip> : null}</span>
    </>
  );
}

/* ---------- The Today panel ---------- */
export default function FollowupsPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const today = iso(now);
  const scope = desk.aiScope;
  const [kept, setKept] = useState<Kept>(FRESH);
  const [loadedScope, setLoadedScope] = useState<string | null>(null);
  const ready = loadedScope === scope;
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [ai, setAi] = useState<{ at: string; by: string; fellBack: number; drafts: Map<string, Draft> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);

  // Shareable cards only. A card's notes quote stays in this browser unless the person asks the AI to reword the drafts.
  const cards = useMemo(() => desk.shareableItems.filter((i) => i.sealed === false), [desk.shareableItems]);
  // R23: the viewer's own cards are never a check-in to themselves; they show under Yours on Today instead.
  const others = useMemo(() => cards.filter((i) => !isMine(i.ownerName, desk.myNames)), [cards, desk.myNames]);
  const { list, held } = useMemo(() => pickFollowups(others, today), [others, today]);
  const ownSoon = useMemo(() => pickFollowups(cards.filter((i) => isMine(i.ownerName, desk.myNames)), today).list.length, [cards, desk.myNames, today]);
  const owners = useMemo(() => [...new Set(cards.map((i) => i.ownerName).filter((n): n is string => !!n))], [cards]);

  const update = useCallback((f: (k: Kept) => Kept) => setKept((k) => { const n = f(k); save(scope, n); return n; }), [scope]);
  useEffect(() => { queueMicrotask(() => { setKept(load(scope)); setLoadedScope(scope); setAi(null); setEdits({}); }); }, [scope]);

  /** The overnight pass: what changed since the last one, then a fresh snapshot. Built-in writer only, so it never spends credits. */
  const prep = useCallback(() => update((k) => {
    const fresh = changesSince(k.snap, cards, today, k.snapDay);
    // A second pass on the same day adds to the morning's list instead of wiping it.
    const changes = k.snapDay === today ? [...fresh, ...k.changes.filter((x) => !fresh.some((y) => y.id === x.id && y.what === x.what))].slice(0, 8) : fresh;
    return { ...k, preppedOn: today, preppedAt: new Date().toISOString(), first: k.snap === null, changes, snap: snapshot(cards), snapDay: today };
  }), [update, cards, today]);
  useEffect(() => {
    // Waits for this person's own store and a board with cards, so a viewer switch never snapshots an empty board.
    if (!ready || !desk.loaded || !cards.length || !kept.on || !shouldPrep(kept.preppedOn, today)) return;
    queueMicrotask(prep);
  }, [ready, desk.loaded, cards.length, kept.on, kept.preppedOn, today, prep]);

  // The palette's "Draft follow-ups" lands here.
  const loaded = desk.loaded;
  useEffect(() => {
    if (!loaded) return;
    const go = () => {
      const h = document.getElementById("followups-title");
      ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    };
    window.addEventListener(FOLLOWUPS_EVENT, go);
    let t: ReturnType<typeof setTimeout> | undefined;
    if (window.location.hash === "#followups") t = setTimeout(go, 300);
    return () => { window.removeEventListener(FOLLOWUPS_EVENT, go); if (t) clearTimeout(t); };
  }, [loaded]);

  const draftFor = (f: FollowCard): Draft => {
    const key = decisionKey(f);
    const base = draftNudge(f, kept.tone, kept.channel);
    const fz = kept.decisions[key] === "approved" || kept.decisions[key] === "sent" ? kept.frozen[key] : undefined;
    if (fz) return { ...draftNudge(f, kept.tone, fz.channel), subject: fz.subject, text: fz.text };
    // An AI draft counts only for the same card, owner, date and quote it was written for (the key holds owner and date).
    const a = ai?.at === `${kept.tone}|${kept.channel}` ? ai.drafts.get(key) : undefined;
    const pick = a && a.to === f.owner && a.quote === f.quote ? a : base;
    const e = edits[`${key}|${kept.tone}|${kept.channel}`];
    return e === undefined ? pick : { ...pick, text: e };
  };
  const decide = (f: FollowCard, d: Decision | null, draft?: Draft) => update((k) => {
    const key = decisionKey(f);
    const decisions = { ...k.decisions };
    const frozen = { ...k.frozen };
    if (d) decisions[key] = d; else { delete decisions[key]; delete frozen[key]; }
    if (d === "approved" && draft) {
      // The quote always rides along: if an edit removed it, approving puts it back.
      const text = draft.text.includes(f.quote) ? draft.text : `${draft.text.trim()}\n\n${c.source}: "${f.quote}"`;
      frozen[key] = { subject: draft.subject, text, channel: draft.channel };
    }
    return { ...k, decisions, frozen };
  });

  const canAi = desk.readers.some((r) => r !== "local") && !desk.outage;
  const rewrite = async () => {
    if (inFlight.current || !list.length) return;
    inFlight.current = true; setBusy(true); setNote(null);
    const t0 = Date.now();
    const at = `${kept.tone}|${kept.channel}`;
    const byId = new Map(cards.map((i) => [i.id, i]));
    try {
      const res = await fetch("/api/followups", {
        method: "POST", headers: aiHeaders(),
        body: JSON.stringify({
          today, tone: kept.tone, channel: kept.channel, owners, local: desk.outage || undefined,
          cards: list.map((f) => ({ id: f.id, title: f.title, owner: f.owner, due: f.due, status: byId.get(f.id)?.status === "in_progress" ? "in_progress" : "open", quote: f.quote, project: f.project })),
        }),
      });
      const j = await res.json().catch(() => null);
      const by = j?.by === "claude" || j?.by === "openai" || j?.by === "local" ? j.by : null;
      const ok = res.ok && j?.ok === true && Array.isArray(j.drafts);
      desk.logAi({ kind: "followup", ok, ms: Date.now() - t0, by, fellBack: by === "local" && canAi, found: ok ? j.drafts.length : undefined, sealed: ok ? j.held : undefined, usage: usageOf(j) });
      if (!ok) { setNote(c.failed); return; }
      // Only drafts for cards still in the queue, still addressed to that card's owner.
      const drafts = new Map<string, Draft>();
      for (const d of j.drafts as Draft[]) { const f = list.find((x) => x.id === d.id); if (f && d.to === f.owner && typeof d.text === "string") drafts.set(decisionKey(f), { ...draftNudge(f, kept.tone, kept.channel), subject: String(d.subject ?? ""), text: d.text }); }
      setAi({ at, by: by ?? "local", fellBack: Number(j.fellBack) || 0, drafts });
      setEdits({});
      if (by === "local") setNote(c.failed);
    } catch { desk.logAi({ kind: "followup", ok: false, ms: Date.now() - t0, by: null, fellBack: false }); setNote(c.failed); } finally { inFlight.current = false; setBusy(false); }
  };

  if (!desk.loaded || !cards.length) return null;
  const pending = list.filter((f) => !kept.decisions[decisionKey(f)]);
  // Rows still open come first, so finished ones never hide a waiting draft behind "Show all".
  const rank = (f: FollowCard) => { const d = kept.decisions[decisionKey(f)]; return d === "sent" || d === "skipped" ? 1 : 0; };
  const ordered = [...list].sort((a, b) => rank(a) - rank(b));
  const shown = all ? ordered : ordered.slice(0, 4);
  // Changes are checked again against the board as it is now: a card sealed or flagged since the pass shows nothing.
  const changes = kept.changes.filter((x) => cards.some((i) => i.id === x.id && !touchesSensitive(i)));
  const by = ai?.at === `${kept.tone}|${kept.channel}` ? ai.by : "local";

  return (
    <Panel title={c.title} icon={MailCheck} meta={c.meta(pending.length)} id="followups">
      <div ref={ref} tabIndex={-1} style={{ outline: "none" }}>
        <p className="mb-3 max-w-[68ch] text-sm text-muted">{c.intro}</p>

        <div className="mb-4 rounded-lg border border-line bg-stone p-3.5" data-testid="overnight">
          <div className="flex flex-wrap items-center gap-2">
            <MoonStar size={18} aria-hidden className="text-muted" />
            <h3 className="font-semibold text-ink">{c.overnight.title}</h3>
            <Chip tone={kept.on ? "ok" : "neutral"}>{kept.on ? c.overnight.on : c.overnight.off}</Chip>
            <span className="ml-auto flex gap-1.5">
              {kept.on ? <Button size="sm" variant="ghost" icon={RotateCcw} onClick={prep}>{c.overnight.runNow}</Button> : null}
              <Button size="sm" onClick={() => update((k) => ({ ...k, on: !k.on }))}>{kept.on ? c.overnight.turnOff : c.overnight.turnOn}</Button>
            </span>
          </div>
          <p className="mt-1.5 text-sm text-ink-body empty:hidden">
            {!kept.on ? c.overnight.offNote : kept.preppedAt && kept.preppedOn === today
              ? `${c.overnight.preparedAt(time(kept.preppedAt))}${changes.length ? "" : ` ${kept.first ? c.overnight.first : c.overnight.none}`}` : null}
          </p>
          {kept.on && changes.length ? (
            <>
              <h4 className="mt-2 text-sm font-semibold text-muted">{c.overnight.changesTitle}</h4>
              <ul className="mt-1 flex flex-col gap-1" data-testid="overnight-changes">
                {changes.map((x) => (
                  <li key={`${x.id}-${x.what}`} className="flex flex-wrap items-center gap-2 text-sm text-ink-body">
                    <Chip tone={x.what === "late" ? "danger" : x.what === "came_due" ? "warn" : x.what === "done" ? "ok" : "neutral"}>{c.overnight.what[x.what]}</Chip>
                    <button type="button" className="cursor-pointer text-left underline decoration-line-strong underline-offset-2 hover:decoration-ink" onClick={() => desk.openItem(x.id)}>{x.title}</button>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {kept.on ? <p className="mt-2 text-xs text-muted">{c.overnight.explain}</p> : null}
        </div>

        {list.length ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
              <Toggle label={c.toneLabel} value={kept.tone} options={TONES} names={c.tones} onChange={(t) => update((k) => ({ ...k, tone: t }))} disabled={busy} />
              <Toggle label={c.channelLabel} value={kept.channel} options={CHANNELS} names={c.channels} onChange={(ch) => update((k) => ({ ...k, channel: ch }))} disabled={busy} />
              {canAi ? (
                <Button size="sm" icon={Sparkles} disabled={busy} title={c.writeHint} onClick={() => void rewrite()}>{busy ? c.writing : c.write}</Button>
              ) : null}
            </div>
            <RunWhile on={busy} label={runs.rewrite.label} expectMs={8000} className="mb-3" testId="followups-run" />
            <p className="mb-2 flex flex-wrap items-center gap-2 text-sm text-muted" aria-live="polite">
              <Chip tone="laurel" icon={Send}>{c.by[by]}</Chip>
              {ai && ai.at === `${kept.tone}|${kept.channel}` && ai.fellBack ? <span>{c.fellBack(ai.fellBack)}</span> : null}
              {note ? <span className="text-warn">{note}</span> : null}
            </p>
            <ul className="flex flex-col gap-2.5" aria-label={c.title}>
              {shown.map((f) => <FollowRow key={f.id} f={f} d={draftFor(f)} decision={kept.decisions[decisionKey(f)]} decide={(x, dr) => decide(f, x, dr)}
                setText={(t) => setEdits((e) => ({ ...e, [`${decisionKey(f)}|${kept.tone}|${kept.channel}`]: t }))} open={() => desk.openItem(f.id)} />)}
            </ul>
            {list.length > 4 ? <Button size="sm" variant="ghost" className="mt-2" onClick={() => setAll((v) => !v)}>{all ? c.showFewer : c.showAll(list.length)}</Button> : null}
          </>
        ) : <p className="rounded-lg border border-dashed border-line-strong bg-stone p-4 text-sm text-muted">{c.empty}</p>}
        {held ? <p className="mt-3 text-xs text-muted">{c.held(held)}</p> : null}
        {ownSoon ? <p className="mt-3 text-xs text-muted" data-testid="followups-own">{mineCopy.ownSkipped(ownSoon)}</p> : null}
      </div>
    </Panel>
  );
}

function FollowRow({ f, d, decision, decide, setText, open }: { f: FollowCard; d: Draft; decision?: Decision; decide: (x: Decision | null, draft?: Draft) => void; setText: (t: string) => void; open: () => void }) {
  const done = decision === "sent" || decision === "skipped";
  // The pressed button goes away when the row changes state; keep keyboard and screen reader focus on this row's title.
  const titleRef = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  const act = (x: Decision | null, draft?: Draft) => { moved.current = true; decide(x, draft); };
  useEffect(() => { if (moved.current) { moved.current = false; titleRef.current?.focus(); } }, [decision]);
  return (
    <li className="rounded-lg border border-line bg-raised p-3.5" data-testid="followup" data-state={decision ?? "waiting"}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p ref={titleRef} tabIndex={-1} className="font-semibold leading-snug text-ink">{f.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-muted">
            {dueChip(f)}<span>{c.to(f.owner)}</span>{f.project ? <span>{f.project}</span> : null}
          </div>
        </div>
        <Button variant="icon" size="sm" icon={ArrowRight} aria-label={c.openCard(f.title)} title={c.openCard(f.title)} onClick={open} />
      </div>
      {done ? (
        <div className="mt-2 flex items-center gap-2">
          {decision === "sent" ? <Chip tone="ok" icon={Check}>{c.sent}</Chip> : <Chip icon={X}>{c.skipped}</Chip>}
          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => act(null)}>{c.undo}</Button>
        </div>
      ) : (
        <>
          {d.channel === "email" ? <p className="mt-2.5 text-sm text-ink-body"><span className="font-semibold text-muted">{c.subjectLabel}: </span>{d.subject}</p> : null}
          <label className="mt-2 block">
            <span className="sr-only">{c.draftLabel(f.owner)}</span>
            <textarea value={d.text} onChange={(e) => setText(e.target.value)} readOnly={decision === "approved"} rows={d.channel === "email" ? 6 : 3} maxLength={1500}
              className="w-full resize-y rounded-lg border border-line-strong bg-raised px-3 py-2 text-[0.9375rem] leading-relaxed text-ink transition-colors hover:border-muted focus-visible:border-laurel read-only:bg-stone" />
          </label>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {decision === "approved" ? (
              <>
                <Chip tone="ok" icon={Check}>{c.approved}</Chip>
                <SendButtons d={d} />
                <Button size="sm" variant="ghost" icon={Check} onClick={() => act("sent")}>{c.markSent}</Button>
                <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => act(null)}>{c.undo}</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="primary" icon={Check} aria-label={c.approveFor(f.title)} onClick={() => act("approved", d)}>{c.approve}</Button>
                <Button size="sm" variant="ghost" icon={X} aria-label={c.skipFor(f.title)} onClick={() => act("skipped")}>{c.skip}</Button>
              </>
            )}
          </div>
        </>
      )}
    </li>
  );
}

/* ---------- The card drawer's "Follow up" section ---------- */
export function DrawerFollowup({ item, now }: { item: Item; now: Date | null }) {
  const [tone, setTone] = useState<Tone>("warm");
  const [channel, setChannel] = useState<Channel>("email");
  const desk = useDesk();
  // R23: no check-in to yourself about your own card.
  if (!now || isMine(item.ownerName, desk.myNames)) return null;
  const ok = nudgeable(item);
  const d = ok ? draftNudge(toFollow(item, iso(now)), tone, channel) : null;
  return (
    <section aria-labelledby="drawer-followup" data-testid="drawer-followup">
      <h3 id="drawer-followup" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-muted"><MailCheck size={16} aria-hidden />{c.drawer.title}</h3>
      {d ? (
        <>
          <p className="mb-2 text-xs text-muted">{c.drawer.note}</p>
          <div className="mb-2 flex flex-wrap gap-x-4 gap-y-2">
            <Toggle label={c.toneLabel} value={tone} options={TONES} names={c.tones} onChange={setTone} />
            <Toggle label={c.channelLabel} value={channel} options={CHANNELS} names={c.channels} onChange={setChannel} />
          </div>
          {channel === "email" ? <p className="mb-1 text-sm text-ink-body"><span className="font-semibold text-muted">{c.subjectLabel}: </span>{d.subject}</p> : null}
          <p className="whitespace-pre-wrap rounded-lg border border-line bg-stone px-3 py-2.5 text-[0.9375rem] text-ink" data-testid="drawer-draft">{d.text}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2"><SendButtons d={d} /></div>
        </>
      ) : <p className="text-sm text-muted">{c.drawer.notEligible}</p>}
    </section>
  );
}
