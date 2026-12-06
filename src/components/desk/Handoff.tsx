"use client";

// From the meeting to Intake (Mo, Dec 6: "I was fumbling around trying to find the area").
// - Suggests which project the notes belong to (an existing one, or a generic new one) and a meeting title, with the reason.
//   At Suggest it waits for Use; at Fill in and Line up, notes handed over from the live room get both filled in, marked
//   AI filled with an Undo. Nothing is applied without being shown.
// - Notes from the room land the person on Sources (Suggest, Fill in). At Line up the desk reads them on its own, with a
//   progress bar, and then lands on the first new card in Needs your yes. Low and medium risk cards then land after the hold with Stop (approval heat map, D-006).
// Rules: src/lib/handoff/suggest.ts. Copy: src/ui/copy/handoff.ts.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, FolderPlus, Folder, Sparkles, Type, Undo2, X } from "lucide-react";
import { useDesk, type Draft } from "@/components/desk/DeskProvider";
import { useAgentic } from "@/components/desk/useAgentic";
import { suggestProject, suggestTitle } from "@/lib/handoff/suggest";
import { landOn } from "@/lib/land/land";
import { NO_PROJECT } from "@/lib/projects/summary";
import { Button, RunProgress } from "@/ui/kit";
import { copy } from "@/ui/copy";
import { handoff as h } from "@/ui/copy/handoff";

const STALE_MS = 30_000;
type Run = { start: number; stage: "read" | "done" | "failed" };
type Filled = { project?: string; title?: string; prevTitle?: string };

/** onRunning: true while the Line up read runs, so Intake shows the read's progress card here only, not twice. */
export default function Handoff({ read, showNew, onRunning }: { read: (over?: Partial<Draft>) => Promise<boolean>; showNew: () => void; onRunning?: (on: boolean) => void }) {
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
        onRunning?.(true);
        void read(over).then((ok) => { setRun({ start, stage: ok ? "done" : "failed" }); onRunning?.(false); });
      } else {
        // The suggestions box sits at the top of Sources; landing there keeps it, the title and the project on screen.
        landOn({ id: ps || ts ? "handoff-suggest" : "sources", kind: "element" });
      }
    });
  }, [handoff, loaded, repo, levelLoaded, clearHandoff, setDraft, level, ps, ts, draft.project, draft.title, draft.notes, railProject, read, onRunning]);

  // How many the run added. Landing on the first of them is Intake's read (readAndLand), so the list order decides.
  const arrived = run ? desk.proposals.filter((p) => (desk.fresh.get(p.id) ?? -1) >= run.start) : [];

  const projectFilled = !!filled.project && draft.project === filled.project;
  const titleFilled = !!filled.title && draft.title === filled.title;
  const projectSuggest = !projectFilled && ps && !draft.project.trim() && !railProject ? ps : null;
  const titleSuggest = !titleFilled && ts && (!draft.title.trim() || draft.title === copy.room.deskTitle) && ts.title !== draft.title ? ts : null;
  const anyFilled = projectFilled || titleFilled;
  const suggestions = anyFilled || ((projectSuggest || titleSuggest) && dismissed !== draft.notes);

  // The Line up run: what the desk already did, then the shared progress card for the read itself (desk.readRun, with its
  // steps, seconds and Cancel), then what it added. Intake hides its own copy of the read card while this one shows.
  const runBox = run ? (
    <div id="handoff-run" data-testid="handoff-run" data-stage={run.stage} data-land-name={h.runTitle} className="mb-4 grid gap-2.5 rounded-xl border border-ai-mark/60 bg-ai p-3.5 text-ai-ink">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[0.9375rem] font-bold"><Sparkles size={18} aria-hidden />{h.runTitle}</p>
        {run.stage !== "read" ? <Button size="sm" variant="ghost" icon={X} className="text-ai-ink" onClick={() => setRun(null)}>{h.close}</Button> : null}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {h.before.map((label) => <li key={label} data-step="done" className="flex items-center gap-1.5"><Check size={15} aria-hidden />{label}</li>)}
      </ul>
      {desk.readRun ? <RunProgress run={desk.readRun} testId="handoff-read" onCancel={desk.readRun.step === 0 ? desk.cancelRead : undefined} /> : null}
      {run.stage === "done" ? (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <span className="font-semibold">{arrived.length ? h.runDone(arrived.length) : h.runNone}</span>
          {arrived.length ? <Button size="sm" variant="primary" onClick={showNew}>{h.showThem}</Button> : null}
          <span className="text-xs">{h.stillApprove}</span>
        </div>
      ) : run.stage === "failed" && !desk.readRun ? <p role="alert" className="text-sm">{h.runFailed}</p> : null}
    </div>
  ) : null;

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
