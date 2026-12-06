"use client";

// From the meeting to Intake (Mo, Dec 6: "I was fumbling around trying to find the area").
// - Suggests which project the notes belong to (an existing one, or a generic new one) and a meeting title, with the reason.
//   At Suggest it waits for Use; at Fill in and Line up, notes handed over from the live room get both filled in, marked
//   AI filled with an Undo. Nothing is applied without being shown.
// - Notes from the room land the person on Sources (Suggest, Fill in). At Line up the desk reads them on its own, with a
//   progress bar, and then lands on the first new card in Needs your yes. A person still approves every card.
// Rules: src/lib/handoff/suggest.ts. Copy: src/ui/copy/handoff.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Circle, CircleDot, FolderPlus, Folder, Sparkles, Type, Undo2, X } from "lucide-react";
import { useDesk, type Draft } from "@/components/desk/DeskProvider";
import { useAgentic } from "@/components/desk/useAgentic";
import { suggestProject, suggestTitle } from "@/lib/handoff/suggest";
import { landOn } from "@/lib/land/land";
import { NO_PROJECT } from "@/lib/projects/summary";
import { Button } from "@/ui/kit";
import { copy } from "@/ui/copy";
import { handoff as h } from "@/ui/copy/handoff";

const STALE_MS = 30_000;
type Run = { start: number; stage: "read" | "done" | "failed"; end?: number };
type Filled = { project?: string; title?: string; prevTitle?: string };

/** Progress for the Line up run: steps 1 and 2 are done at once; reading creeps toward 95% and jumps to 100% when saved. */
export function runPercent(elapsedMs: number, expectedMs: number, done: boolean): number {
  if (done) return 100;
  return Math.min(95, Math.round(30 + 65 * (1 - Math.exp(-elapsedMs / Math.max(1, expectedMs)))));
}

/** read: Intake's read, which also lands on the first new card. showNew: Intake's jump to the new cards (same order as the list). */
export default function Handoff({ read, showNew }: { read: (over?: Partial<Draft>) => Promise<boolean>; showNew: () => void }) {
  const desk = useDesk();
  const { draft } = desk;
  const { level, loaded: levelLoaded } = useAgentic();
  const names = desk.projects.map((p) => p.name).filter((n): n is string => !!n);
  const namesKey = names.join("\u0000");
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by the names' text, not the array's identity
  const ps = useMemo(() => suggestProject(draft.notes, names), [draft.notes, namesKey]);
  const ts = useMemo(() => suggestTitle(draft.notes, draft.date || null), [draft.notes, draft.date]);
  const [filled, setFilled] = useState<Filled>({});
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(0);
  const took = useRef<number | null>(null);
  const railProject = desk.project && desk.project !== NO_PROJECT ? desk.project : "";

  // Notes handed over from the room: fill (Fill in, Line up), land, and at Line up read them right away. Once per handoff.
  const { handoff, loaded, repo, clearHandoff, setDraft } = desk;
  useEffect(() => {
    if (!handoff || !loaded || !repo || !levelLoaded || took.current === handoff) return;
    took.current = handoff;
    queueMicrotask(() => {
      clearHandoff();
      // A handoff that waited too long (the person left Intake before the desk loaded) never starts a read later on.
      if (Date.now() - handoff > STALE_MS) return;
      const over: Partial<Draft> = {};
      if (level !== "suggest") {
        if (ps && !draft.project.trim() && !railProject) over.project = ps.name;
        if (ts && (!draft.title.trim() || draft.title === copy.room.deskTitle)) over.title = ts.title;
      }
      if (over.project || over.title) { setDraft(over); setFilled({ project: over.project, title: over.title, prevTitle: draft.title }); }
      if (level === "lineup" && draft.notes.trim()) {
        const start = Date.now();
        setRun({ start, stage: "read" });
        landOn({ id: "handoff-run", kind: "element" });
        setNow(start);
        void read(over).then((ok) => setRun({ start, stage: ok ? "done" : "failed", end: Date.now() }));
      } else {
        // The suggestions box sits at the top of Sources; landing there keeps it, the title and the project on screen.
        landOn({ id: ps || ts ? "handoff-suggest" : "sources", kind: "element" });
      }
    });
  }, [handoff, loaded, repo, levelLoaded, clearHandoff, setDraft, level, ps, ts, draft.project, draft.title, draft.notes, railProject, read]);

  // A clock for the bar while reading.
  useEffect(() => {
    if (run?.stage !== "read") return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [run?.stage]);

  // How many the run added. Landing on the first of them is Intake's read (readAndLand), so the list order decides.
  const arrived = run ? desk.proposals.filter((p) => (desk.fresh.get(p.id) ?? -1) >= run.start) : [];

  const projectFilled = !!filled.project && draft.project === filled.project;
  const titleFilled = !!filled.title && draft.title === filled.title;
  const projectSuggest = !projectFilled && ps && !draft.project.trim() && !railProject ? ps : null;
  const titleSuggest = !titleFilled && ts && (!draft.title.trim() || draft.title === copy.room.deskTitle) && ts.title !== draft.title ? ts : null;
  const anyFilled = projectFilled || titleFilled;
  const suggestions = anyFilled || ((projectSuggest || titleSuggest) && dismissed !== draft.notes);

  const runBox = run ? (() => {
    const elapsed = Math.max(0, (run.end ?? now) - run.start);
    const expected = desk.reader === "local" ? 2500 : 12_000;
    const pct = run.stage === "failed" ? 0 : runPercent(elapsed, expected, run.stage === "done");
    const at = run.stage === "done" ? 4 : 3;
    return (
      <div id="handoff-run" data-testid="handoff-run" data-stage={run.stage} data-land-name={h.runTitle} className="mb-4 rounded-xl border border-ai-mark/60 bg-ai p-4 text-ai-ink">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[0.9375rem] font-bold"><Sparkles size={18} aria-hidden />{h.runTitle}</p>
          {run.stage !== "read" ? <Button size="sm" variant="ghost" icon={X} className="text-ai-ink" onClick={() => setRun(null)}>{h.close}</Button> : null}
        </div>
        <ol className="mt-3 grid gap-1.5 text-sm">
          {h.steps.map((label, i) => {
            const k = i + 1;
            const state = run.stage === "failed" ? (k < 3 ? "done" : k === 3 ? "failed" : "todo") : k < at || run.stage === "done" ? "done" : k === at ? "now" : "todo";
            const Icon = state === "done" ? Check : state === "now" ? CircleDot : Circle;
            return (
              <li key={label} data-step={state} className={`flex items-center gap-2 ${state === "todo" ? "opacity-60" : ""} ${state === "failed" ? "text-porphyry" : ""}`}>
                <Icon size={16} aria-hidden className={state === "done" ? "desk-pop" : ""} />
                <span className={state === "now" ? "font-semibold" : ""}>{label}</span>
              </li>
            );
          })}
        </ol>
        {run.stage !== "failed" ? (
          <>
            <div role="progressbar" aria-label={h.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="mt-3 h-2.5 overflow-hidden rounded-[2px] border border-ai-mark/60 bg-raised">
              <div className="h-full bg-ai-mark transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${Math.max(pct, 3)}%` }} />
            </div>
            <p role="status" aria-atomic className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs">
              <span>{run.stage === "done" ? (arrived.length ? h.runDone(arrived.length) : h.runNone) : h.reading}</span>
              <span aria-hidden className="tabular-nums">{h.stepOf(at, 4)} &middot; {h.elapsed(Math.max(0, Math.round(elapsed / 1000)))}</span>
            </p>
          </>
        ) : <p role="alert" className="mt-3 text-sm">{h.runFailed}</p>}
        {run.stage === "done" && arrived.length ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" onClick={showNew}>{h.showThem}</Button>
            <span className="text-xs">{h.stillApprove}</span>
          </div>
        ) : null}
      </div>
    );
  })() : null;

  if (!runBox && !suggestions) return null;
  return (
    <>
      {runBox}
      {suggestions ? (
        <div id="handoff-suggest" data-testid="handoff-suggest" data-land-name={anyFilled ? h.filledTitle : h.suggestTitle} className="mb-4 grid gap-2.5 rounded-xl border border-ai-mark/60 bg-ai px-3.5 py-3 text-sm text-ai-ink">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold"><Sparkles size={15} aria-hidden />{anyFilled ? h.filledTitle : h.suggestTitle}</p>
            {!anyFilled ? <Button size="sm" variant="ghost" icon={X} className="text-ai-ink" onClick={() => setDismissed(draft.notes)}>{h.dismiss}</Button> : null}
          </div>
          {anyFilled ? <p className="-mt-1.5 text-xs">{run ? h.filledUsed : h.filledNote}</p> : null}
          {projectFilled || projectSuggest ? (() => {
            const s = projectFilled ? (ps && ps.name === filled.project ? ps : null) : projectSuggest!;
            const name = projectFilled ? filled.project! : projectSuggest!.name;
            const fresh = s ? !s.existing : false;
            return (
              <div data-ai="project" data-state={projectFilled ? "filled" : "suggested"} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex items-center gap-1 font-semibold">{fresh ? <FolderPlus size={14} aria-hidden /> : <Folder size={14} aria-hidden />}{h.project}</span>
                <span className="rounded-lg border border-ai-mark bg-raised px-2 py-1 font-semibold text-ink">{name}</span>
                {s ? <span className="rounded-[2px] border border-ai-mark/60 px-1.5 py-0.5 text-xs font-semibold">{fresh ? h.newProject : h.existing}</span> : null}
                {s ? <span className="min-w-0">{h.projectWhy(s.why)}</span> : null}
                {projectFilled && run ? null : projectFilled
                  ? <Button size="sm" variant="ghost" icon={Undo2} aria-label={h.undoProject} className="ml-auto text-ai-ink" onClick={() => { setDraft({ project: "" }); setFilled((f) => ({ ...f, project: undefined })); }}>{h.undo}</Button>
                  : <Button size="sm" aria-label={h.useProject(name)} className="ml-auto" onClick={() => setDraft({ project: name })}>{h.use}</Button>}
              </div>
            );
          })() : null}
          {titleFilled || titleSuggest ? (() => {
            const t = titleFilled ? filled.title! : titleSuggest!.title;
            const why = ts ? h.titleWhy(ts.topic) : null;
            return (
              <div data-ai="title" data-state={titleFilled ? "filled" : "suggested"} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex items-center gap-1 font-semibold"><Type size={14} aria-hidden />{h.title}</span>
                <span className="rounded-lg border border-ai-mark bg-raised px-2 py-1 font-semibold text-ink">{t}</span>
                {why ? <span className="min-w-0">{why}</span> : null}
                {titleFilled && run ? null : titleFilled
                  ? <Button size="sm" variant="ghost" icon={Undo2} aria-label={h.undoTitle} className="ml-auto text-ai-ink" onClick={() => { setDraft({ title: filled.prevTitle ?? "" }); setFilled((f) => ({ ...f, title: undefined })); }}>{h.undo}</Button>
                  : <Button size="sm" aria-label={h.useTitle(t)} className="ml-auto" onClick={() => setDraft({ title: t })}>{h.use}</Button>}
              </div>
            );
          })() : null}
          {(projectFilled || projectSuggest) && ps && !ps.existing ? <p className="text-xs">{h.privacy}</p> : null}
        </div>
      ) : null}
    </>
  );
}
