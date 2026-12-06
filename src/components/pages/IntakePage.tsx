"use client";

import { HelpTip } from "@/components/shell/HelpTip";
// Intake: bring in a meeting, read it, and approve what belongs on the board.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { ArrowUp, CheckCheck, ChevronLeft, ChevronRight, Eye, FileText, ListChecks } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { landOn, onLandRequest, pendingLanding } from "@/lib/land/land";
import Handoff from "@/components/desk/Handoff";
import { arrivalOrder } from "@/lib/handoff/fresh";
import { handoff as hc } from "@/ui/copy/handoff";
import type { Draft } from "@/components/desk/DeskProvider";
import { stack as stackCopy } from "@/ui/copy/stack";
import { useTrust } from "@/components/desk/useTrust";
import { QuickYes, TrustOffer, areaName } from "@/components/desk/QuickYes";
import { canGraduate, quickEligible } from "@/lib/trust/ledger";
import { trust as trustCopy } from "@/ui/copy/trust";
import { useDesk } from "@/components/desk/DeskProvider";
import ProposalCard, { type Picks } from "@/components/desk/ProposalCard";
import { useAgentic } from "@/components/desk/useAgentic";
import { useNow } from "@/components/desk/useNow";
import { canFill, fillFor, ready as isReady, type Fill } from "@/lib/agentic/level";
import { approveRisk, band, gate, type Band } from "@/lib/agentic/risk";
import { agentic as ac } from "@/ui/copy/agentic";
import type { Edits } from "@/components/desk/DeskProvider";
import { goalFor } from "@/lib/deadlines/suggest";
import HandItem from "@/components/desk/HandItem";
import ImportFile, { useImport } from "@/components/desk/ImportFile";
import DueRadar from "@/components/desk/DueRadar";
import MeetingSources from "@/components/desk/MeetingSources";
import { ProjectPicker, projectLabel } from "@/components/desk/Projects";
import { NO_PROJECT, proposalProject } from "@/lib/projects/summary";
import { MAX_PROJECT } from "@/lib/data/types";
import { Button, Field, PageHeader, Panel, RunProgress, Stat, fieldClass } from "@/ui/kit";
import type { Reader } from "@/lib/ai/select";
import { copy } from "@/ui/copy";
import { mine as mineCopy } from "@/ui/copy/mine";

/** How long Line up holds routine cards, with Stop, before they land. */
const HOLD_MS = 8000;

// How many Intake pages are mounted: leaving Intake marks its New cards seen, but a quick remount (React's dev double
// mount, or a same-page navigation) must not.
let mountedIntakes = 0;

export default function IntakePage() {
  const desk = useDesk();
  const { draft } = desk;
  const imp = useImport();
  const proposals = desk.project === null ? desk.proposals : desk.proposals.filter((p) => proposalProject(p, desk.meetings) === desk.project);
  // Earned autonomy: proposals in areas the person trusts wait in a checked list; the rest are reviewed one by one.
  const tr = useTrust();
  // "Review this one on its own" sends a quick-list proposal back to the full card, with Edit and Reject.
  const [pulled, setPulled] = useState<Set<string>>(new Set());
  const quick = proposals.filter((p) => !pulled.has(p.id) && quickEligible(p.data, tr.ledger));
  // The agentic dial (src/lib/agentic/level.ts): what the desk fills on each card, and what a person has set by hand.
  // Picks live here, not in each card, so the approve buttons above the list approve exactly what each card shows.
  const { level } = useAgentic();
  const [picks, setPicks] = useState<Record<string, Picks>>({});
  // Today, read after mount; until then nothing is filled, so a fill never flickers from one date to another.
  const now = useNow();
  const today = now ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}` : null;
  const meetingDate = new Map(desk.meetings.map((m) => [m.id, m.meetingDate]));
  const fills = new Map<string, Fill>(proposals.map((p) => [p.id, today ? fillFor({ ...p.data, hr_function: (picks[p.id]?.area ?? p.data.hr_function) as typeof p.data.hr_function }, { level, profiles: desk.profiles, meetingDate: meetingDate.get(p.meetingId), today, goal: goalFor(desk.goals, proposalProject(p, desk.meetings)) }) : {}]));
  // The same fills as at Auto, for the walk's "Auto would press this" offer at Suggest (Fill in and Auto fill the same).
  const fillsAuto = level === "suggest" ? new Map<string, Fill>(proposals.map((p) => [p.id, today ? fillFor({ ...p.data, hr_function: (picks[p.id]?.area ?? p.data.hr_function) as typeof p.data.hr_function }, { level: "lineup", profiles: desk.profiles, meetingDate: meetingDate.get(p.meetingId), today, goal: goalFor(desk.goals, proposalProject(p, desk.meetings)) }) : {}])) : fills;
  const shown = (p: (typeof proposals)[number], fm: Map<string, Fill> = fills) => {
    const f = fm.get(p.id) ?? {}, k = picks[p.id] ?? {};
    return { owner: k.owner ?? p.data.owner.name ?? f.owner?.name ?? "", due: k.due ?? p.data.due.date ?? f.due?.date ?? "" };
  };
  const editsFor = (p: (typeof proposals)[number]): Edits | undefined => {
    const v = shown(p), k = picks[p.id] ?? {}, e: Edits = {};
    if (k.title?.trim() && k.title.trim() !== p.data.title) e.title = k.title.trim();
    if (k.area && k.area !== p.data.hr_function) e.hrFunction = k.area;
    if ((v.owner.trim() || null) !== p.data.owner.name) e.ownerName = v.owner.trim() || null;
    if ((v.due || null) !== p.data.due.date) e.dueDate = v.due || null;
    return Object.keys(e).length ? e : undefined;
  };
  const forget = (id: string) => setPicks((x) => { if (!(id in x)) return x; const { [id]: _gone, ...rest } = x; void _gone; return rest; });
  // How many AI-filled owners and dates a batch approve would save: said on the button's line, since a phone shows one card at a time.
  const aiCount = (list: typeof proposals) => list.reduce((n, p) => { const f = fills.get(p.id) ?? {}, k = picks[p.id] ?? {}; return n + (f.owner && k.owner === undefined && !p.data.owner.name ? 1 : 0) + (f.due && k.due === undefined && !p.data.due.date ? 1 : 0); }, 0);
  // The heat map (src/lib/agentic/risk.ts): at Line up, low and medium risk cards (standard, complete, nothing flagged
  // or ambiguous, owner and date stated or AI filled) go to the board on their own after a hold the person can stop.
  // High and critical still wait for a person one at a time: blanks, flags, other apps' notes, one-person, sealed.
  // One place decides each card's band, so the Intake hold and the Sprig walk (which reads data-risk on the card) agree.
  const riskOf = (p: (typeof proposals)[number], fm: Map<string, Fill> = fills): Band | undefined => {
    if (!today || !desk.loaded || desk.viewerIsColleague) return undefined;
    const v = shown(p, fm), k = picks[p.id];
    if (k && Object.keys(k).length) return "high"; // a person is working on this card: it is theirs to approve
    const filled = !p.data.owner.name || !p.data.due.date;
    const m = desk.meetings.find((x) => x.id === p.meetingId);
    // The demo's waiting proposals are the demo of this list: they wait for a person at every level (src/lib/data/projects.ts).
    if (m?.demo) return "high";
    const outside = !m || !!m.source || !!m.fromApp;
    return band(approveRisk(p.data, { owner: v.owner, due: v.due, filled, outside }));
  };
  const autoList = proposals.filter((p) => { const b = riskOf(p); return !!b && gate(level, b) === "auto"; });
  const autoRef = useRef({ list: autoList, editsFor, desk });
  useEffect(() => { autoRef.current = { list: autoList, editsFor, desk }; });
  // A hold before anything lands: the cards wait HOLD_MS with a Stop button, so the person can always say no first.
  // Stopped cards stay in the Ready list for one press. Each card is held once: never a retry loop.
  const tried = useRef(new Set<string>());
  const [hold, setHold] = useState<{ ids: string[]; key: number } | null>(null);
  const autoKey = autoList.map((p) => p.id).join(",");
  useEffect(() => {
    const fresh = autoRef.current.list.filter((p) => !tried.current.has(p.id));
    if (!fresh.length) return;
    fresh.forEach((p) => tried.current.add(p.id));
    queueMicrotask(() => setHold((h) => ({ ids: [...(h?.ids ?? []), ...fresh.map((p) => p.id)], key: Date.now() })));
  }, [autoKey]);
  useEffect(() => {
    if (!hold) return;
    const t = setTimeout(() => {
      // Read again when the hold ends: a card that changed, or a dial moved off Line up, no longer lands.
      const { list, editsFor: edits, desk: d } = autoRef.current;
      const go = list.filter((p) => hold.ids.includes(p.id));
      setHold(null);
      if (!go.length) return;
      void d.approveMany(go, edits).then((ok) => { if (ok) d.say({ tone: "ok", text: ac.autoAdded(go.length) }); });
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [hold]);
  // Moving the dial off Line up cancels the hold without counting it as a Stop, so the cards can be held again later.
  useEffect(() => {
    if (level === "lineup") return;
    queueMicrotask(() => setHold((h) => { h?.ids.forEach((id) => tried.current.delete(id)); return null; }));
  }, [level]);
  const readyIds = new Set(level === "lineup" ? proposals.filter((p) => { const v = shown(p); return isReady(p.data, v.owner, v.due); }).map((p) => p.id) : []);
  // New arrivals first (newest first), then Ready at "Line up", then the order the notes gave (src/lib/handoff/fresh.ts).
  const each = arrivalOrder(proposals.filter((p) => !quick.includes(p)), desk.fresh, readyIds);
  const freshEach = each.filter((p) => desk.fresh.has(p.id));
  const freshCount = freshEach.length;
  const jumpToNew = () => landOn(freshEach[0] ? { id: freshEach[0].id, kind: "item" } : { id: "needs-yes", kind: "element" });
  // After a read, land on the first card it added, so nobody hunts for where the work went.
  const [landFrom, setLandFrom] = useState<number | null>(null);
  // While the Line up run reads (Handoff), its card shows the read's progress; the one under Read the notes stays hidden.
  const [liningUp, setLiningUp] = useState(false);
  const { readNotes } = desk;
  const readAndLand = useCallback(async (over?: Partial<Draft>) => {
    const t0 = Date.now();
    const ok = await readNotes(over);
    if (ok) { setLandFrom(t0); setTimeout(() => setLandFrom((f) => (f === t0 ? null : f)), 6000); }
    return ok;
  }, [readNotes]);
  const landId = landFrom === null ? null : (each.find((p) => (desk.fresh.get(p.id) ?? -1) >= landFrom)?.id ?? null);
  useEffect(() => {
    if (!landId) return;
    queueMicrotask(() => { setLandFrom(null); landOn({ id: landId, kind: "item" }); });
  }, [landId]);
  // Leaving Intake marks what it showed as seen: New lasts until the person steps out (or decides on the card).
  const freshRef = useRef<string[]>([]);
  const freshKey = [...desk.fresh.keys()].join(",");
  useEffect(() => { freshRef.current = freshKey ? freshKey.split(",") : []; }, [freshKey]);
  const { seeFresh } = desk;
  useEffect(() => {
    mountedIntakes++;
    return () => {
      mountedIntakes--;
      const ids = freshRef.current;
      setTimeout(() => { if (mountedIntakes === 0) seeFresh(ids); }, 0);
    };
  }, [seeFresh]);
  const readyList = each.filter((p) => readyIds.has(p.id) && canFill(p.data));
  const decided = async (p: (typeof proposals)[number], ok: Promise<boolean>, outcome: "clean" | "edited" | "rejected") => {
    const forKey = tr.key;
    if (await ok && tr.note(p, outcome, forKey)) desk.say({ tone: "warn", text: trustCopy.dropped(areaName(p.data.hr_function)) });
  };
  // Phone stack: which proposal is showing. Approving or rejecting one shrinks the list, so clamp.
  const [stackAt, setAt] = useState(0);
  const at = Math.max(0, Math.min(stackAt, each.length - 1));
  // A landing on one proposal (from the radar, the pressure map or Today) brings it to the top of the phone stack,
  // so the shell can find it, scroll to it and light it up. Ids only.
  const eachIds = each.map((p) => p.id).join(",");
  useEffect(() => {
    const show = (id: string) => { const k = eachIds.split(",").indexOf(id); if (k >= 0) setAt(k); };
    const p = pendingLanding();
    if (p?.kind === "item") queueMicrotask(() => show(p.id));
    return onLandRequest((t) => { if (t.kind === "item") show(t.id); });
  }, [eachIds]);
  const standard = proposals.filter((p) => canGraduate(p.data));
  const stats = {
    actions: proposals.length,
    owner: proposals.filter((p) => !p.data.owner.name).length,
    date: proposals.filter((p) => !p.data.due.date).length,
    sealed: proposals.filter((p) => p.data.sensitivity.level === "sealed").length,
  };
  return (
    <>
      <PageHeader title={copy.intake.title} subtitle={copy.intake.subtitle} actions={<ProjectPicker />} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Below xl the column dissolves into the grid so the radar can sit after "Needs your yes" on a phone. */}
        <div className="flex flex-col gap-5 max-xl:contents">
          <div data-guide="sources"><MeetingSources compact /></div>
          <Panel title={copy.intake.sources} icon={FileText} id="sources" domId="sources">
            <Handoff read={readAndLand} showNew={jumpToNew} onRunning={setLiningUp} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]">
              <Field label={copy.desk.meetingTitle}><input value={draft.title} onChange={(e) => desk.setDraft({ title: e.target.value })} className={fieldClass} /></Field>
              <Field label={copy.desk.meetingDate}><input type="date" value={draft.date} onChange={(e) => desk.setDraft({ date: e.target.value })} className={fieldClass} /></Field>
            </div>
            <div className="mt-3">
              <Field label={copy.projects.field} hint={copy.projects.fieldHint}>
                <input
                  value={draft.project}
                  maxLength={MAX_PROJECT}
                  list="hrid-projects"
                  placeholder={desk.project && desk.project !== NO_PROJECT ? desk.project : ""}
                  onChange={(e) => desk.setDraft({ project: e.target.value })}
                  className={fieldClass}
                />
                <datalist id="hrid-projects">{desk.projects.filter((p) => p.name).map((p) => <option key={p.key} value={projectLabel(p)} />)}</datalist>
              </Field>
            </div>
            <div className="mt-3">
              <Field label={copy.desk.notesLabel}>
                <textarea
                  data-guide="notes"
                  value={draft.notes}
                  onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
                  onDrop={imp.onDrop}
                  onChange={(e) => desk.setDraft({ notes: e.target.value })}
                  rows={12}
                  placeholder={copy.desk.notesPlaceholder}
                  className="min-h-48 w-full resize-y rounded-lg border border-line-strong bg-raised p-3 text-[0.9375rem] leading-relaxed text-ink placeholder:text-muted"
                />
              </Field>
              <ImportFile imp={imp} />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button data-guide="read" variant="primary" icon={Eye} disabled={desk.busy || !draft.notes.trim() || !desk.repo} onClick={() => void readAndLand()}>
                {desk.busy ? copy.desk.reading : copy.intake.readTheNotes}
              </Button>
              <Button data-guide="sample" onClick={desk.loadSample}>{copy.desk.loadSample}</Button>
              <label className="ml-auto inline-flex max-w-full flex-wrap items-center gap-2 text-sm text-muted">
                {copy.desk.readerLabel}
                <select value={desk.reader} onChange={(e) => desk.setReader(e.target.value as Reader)} disabled={desk.busy} className="min-h-10 max-w-full min-w-0 cursor-pointer rounded-lg border border-line-strong bg-raised px-2 text-sm text-ink transition-colors hover:border-muted disabled:cursor-default disabled:opacity-45">
                  {desk.readers.map((r) => <option key={r} value={r}>{r === "openai" && desk.readers.includes("claude") ? copy.desk.readerShortBackup : copy.desk.readerShort[r]}</option>)}
                </select>
              </label>
            </div>
            {desk.readRun && !liningUp ? (
              <RunProgress className="mt-3" testId="read-run" run={desk.readRun}
                onCancel={desk.readRun.step === 0 ? desk.cancelRead : undefined}
                onRetry={desk.readRun.state === "failed" && draft.notes.trim() ? () => { void desk.readNotes(); } : undefined} />
            ) : null}
            {!desk.live && desk.reader === "claude" ? <p className="mt-2 text-xs text-muted">{copy.desk.guestReaderNote}</p> : null}
            <label className="mt-3 inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={desk.outage} onChange={(e) => desk.setOutage(e.target.checked)} className="size-5 accent-[var(--laurel)]" />
              {copy.desk.simulateOutage}
            </label>
            <HandItem open={desk.handOpen} onToggle={desk.setHandOpen} onAdd={desk.addHand} busy={desk.busy} />
          </Panel>
          <div data-advanced className="contents">
          <Panel title={copy.intake.stats} icon={ListChecks}>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <Stat value={stats.actions} label={copy.intake.statActions} />
              <Stat value={stats.owner} label={copy.intake.statOwner} />
              <Stat value={stats.date} label={copy.intake.statDate} />
              <Stat value={stats.sealed} label={copy.intake.statSealed} />
            </div>
          </Panel>
          <div className="max-xl:order-last"><DueRadar /></div>
          </div>
        </div>
        {/* Sized to what is waiting, not to the tall left column: at xl it no longer stretches, it stays in view beside the
            form while you scroll, and a long list scrolls inside it. The floor is about four compact rows, so a short list
            still reads as the place to work; the ceiling is the screen, so the Guide and landings always center on cards. */}
        <Panel
          title={copy.intake.needsYes}
          icon={CheckCheck}
          id="needs-yes"
          domId="needs-yes"
          tip={<HelpTip tip="needsYes" />}
          meta={proposals.length ? copy.intake.waiting(proposals.length) : undefined}
          className="flex flex-col sm:max-h-[max(34rem,calc(100dvh-7rem))] sm:min-h-[min(36rem,calc(100dvh-7rem))] xl:sticky xl:top-[76px] xl:self-start"
        >
          {proposals.length ? (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p data-testid="needs-yes-sort" className="min-w-0 text-xs text-muted">{hc.sorted(level === "lineup", freshCount > 0)}</p>
              {freshCount ? (
                <button type="button" data-testid="new-jump" onClick={jumpToNew} aria-label={hc.jumpLabel(freshCount)} className="desk-pop inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[2px] border border-ok/45 bg-ok-soft px-2.5 text-sm font-semibold text-ok transition-colors duration-150 hover:brightness-95 active:brightness-90">
                  <ArrowUp size={15} aria-hidden />{hc.jump(freshCount)}
                </button>
              ) : null}
            </div>
          ) : null}
          {standard.length > 1 || readyList.length || hold?.ids.length ? (
            <div className="mb-2 grid gap-2">
              {level === "lineup" && hold && hold.ids.length ? (
                <div data-testid="auto-hold" role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ai-mark/60 bg-ai px-3 py-2">
                  <p className="text-sm text-ai-ink">{ac.holding(hold.ids.length, HOLD_MS / 1000)}</p>
                  <Button size="sm" onClick={() => setHold(null)}>{ac.stop}</Button>
                </div>
              ) : null}
              {level === "lineup" && proposals.some((p) => desk.meetings.find((m) => m.id === p.meetingId)?.demo) ? (
                <p data-testid="demo-held" className="text-sm text-muted">{ac.demoHeld}</p>
              ) : null}
              {readyList.length ? (
                <div data-testid="ready-bar" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ai-mark/60 bg-ai px-3 py-2">
                  <p className="text-sm text-ai-ink">{ac.readyNote(readyList.length)}</p>
                  <Button variant="primary" icon={CheckCheck} size="sm" disabled={desk.pending.has("approve-quick") || desk.pending.has("approve-all")} onClick={() => desk.approveMany(readyList, editsFor)}>{ac.approveReady(readyList.length)}</Button>
                </div>
              ) : null}
              {standard.length > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-muted">{copy.desk.approveAllNote}{aiCount(standard) ? <span className="mt-0.5 block text-ai-ink">{ac.allIncludes(aiCount(standard))}</span> : null}</p>
                  <Button icon={CheckCheck} size="sm" disabled={desk.pending.has("approve-all") || desk.pending.has("approve-quick")} onClick={() => desk.approveMany(standard, editsFor)}>{copy.desk.approveAll(standard.length)}</Button>
                </div>
              ) : null}
            </div>
          ) : null}
          <div data-testid="needs-yes-list" className="-mx-2 min-h-0 flex-1 px-2 pb-1 [scrollbar-gutter:stable] sm:overflow-y-auto">
          <TrustOffer tr={tr} />
          <QuickYes tr={tr} list={quick} onReview={(id) => { setPulled((s) => new Set(s).add(id)); setAt(0); }} />
          {each.length === 0 ? (
            proposals.length ? null : <DeskEmpty>{desk.viewerIsColleague ? copy.desk.colleagueProposals : copy.regions.review.empty}{desk.live ? <span className="mt-1 block text-xs" data-testid="intake-teammate-note">{mineCopy.intakeNote}</span> : null}</DeskEmpty>
          ) : (
            <>
            {each.length > 1 ? (
              <div role="group" aria-label={stackCopy.label} className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line bg-stone px-2 py-1.5 sm:hidden">
                <button className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-raised text-ink transition-colors duration-150 hover:bg-stone-2 disabled:pointer-events-none disabled:opacity-45" aria-label={stackCopy.prev} disabled={at === 0} onClick={() => setAt(at - 1)}><ChevronLeft size={18} aria-hidden /></button>
                <p aria-live="polite" className="text-sm font-semibold text-ink">{stackCopy.position(at + 1, each.length)}</p>
                <button className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-raised text-ink transition-colors duration-150 hover:bg-stone-2 disabled:pointer-events-none disabled:opacity-45" aria-label={stackCopy.next} disabled={at >= each.length - 1} onClick={() => setAt(at + 1)}><ChevronRight size={18} aria-hidden /></button>
              </div>
            ) : null}
            <ol className="flex flex-col">
              {each.map((p, k) => (
                <ProposalCard
                  profiles={desk.profiles}
                  people={desk.members.map((m) => m.name)}
                  key={p.id}
                  stack={k === at ? "current" : "hidden"}
                  n={k + 1}
                  p={p}
                  areas={desk.areas}
                  goal={p.data.sensitivity.level === "standard" ? goalFor(desk.goals, proposalProject(p, desk.meetings)) : null}
                  busy={desk.pending.has(`p:${p.id}`) || desk.pending.has("approve-all") || (readyIds.has(p.id) && desk.pending.has("approve-quick"))}
                  fill={fills.get(p.id)}
                  picks={picks[p.id]}
                  onPick={(field, value) => setPicks((x) => ({ ...x, [p.id]: { ...x[p.id], [field]: value } }))}
                  ready={readyIds.has(p.id)}
                  risk={riskOf(p)}
                  riskAuto={riskOf(p, fillsAuto)}
                  fresh={desk.fresh.has(p.id)}
                  onApprove={(edits) => { forget(p.id); return decided(p, desk.approve(p, edits), edits ? "edited" : "clean"); }}
                  onReject={() => { forget(p.id); return decided(p, desk.reject(p), "rejected"); }}
                  onApproveShared={(edits) => desk.approveShared(p, edits)}
                />
              ))}
            </ol>
            </>
          )}
          </div>
        </Panel>
      </div>
    </>
  );
}
