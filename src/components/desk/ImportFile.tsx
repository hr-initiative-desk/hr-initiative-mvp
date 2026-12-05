"use client";

// Import a meeting file into the Intake notes: Tactiq TXT, caption files (.vtt, .srt), Granola's CSV export, Markdown or text.
// Everything is read in this browser. Nothing leaves it until the person presses "Read the notes".
import { useRef, useState, type DragEvent } from "react";
import { FileUp, Undo2 } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button } from "@/ui/kit";
import { csvMeetings, importText, refuse, titleFromName, type CsvMeeting } from "@/lib/import/transcript";
import { copy } from "@/ui/copy";

const ACCEPT = ".txt,.md,.markdown,.vtt,.srt,.csv,.text,text/plain,text/csv,text/vtt";

export function useImport() {
  const desk = useDesk();
  const [note, setNote] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const [rows, setRows] = useState<CsvMeeting[] | null>(null);
  const [prior, setPrior] = useState<{ notes: string; title: string; date: string } | null>(null);

  const place = (notes: string, title: string | null, date: string | null, label: string, cut: boolean) => {
    const d = desk.draft;
    setPrior(d.notes.trim() ? { notes: d.notes, title: d.title, date: d.date } : null);
    desk.setDraft({ notes, ...(title && !d.title.trim() ? { title } : {}), ...(date && !d.date ? { date } : {}) });
    setRows(null);
    setNote({ tone: "ok", text: cut ? copy.importer.cut(label) : copy.importer.done(label) });
  };

  async function take(file: File | undefined) {
    if (!file) return;
    const why = refuse(file.name, file.size);
    if (why) { setNote({ tone: "warn", text: why === "big" ? copy.importer.big : copy.importer.binary }); return; }
    let text: string;
    try { text = await file.text(); } catch { setNote({ tone: "warn", text: copy.importer.failed }); return; }
    if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
      const list = csvMeetings(text);
      if (!list.length) { setNote({ tone: "warn", text: copy.importer.csvEmpty }); return; }
      if (list.length === 1) { place(list[0].notes, list[0].title, list[0].date, list[0].title, false); return; }
      setRows(list); setNote({ tone: "ok", text: copy.importer.pick(list.length) });
      return;
    }
    const r = importText(file.name, text);
    if (!r.notes) { setNote({ tone: "warn", text: copy.importer.emptyFile }); return; }
    place(r.notes, r.title, r.date, titleFromName(file.name) ?? file.name, r.cut);
  }

  const undo = () => { if (prior) desk.setDraft(prior); setPrior(null); setNote(null); };
  const pickRow = (k: number) => { const m = rows?.[k]; if (m) place(m.notes.slice(0, 30_000), m.title, m.date, m.title, m.notes.length > 30_000); };
  const onDrop = (e: DragEvent) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); void take(e.dataTransfer.files[0]); };
  return { take, note, rows, pickRow, prior, undo, onDrop };
}

export default function ImportFile({ imp }: { imp: ReturnType<typeof useImport> }) {
  const input = useRef<HTMLInputElement>(null);
  const desk = useDesk();
  return (
    <div className="mt-3 rounded-lg border border-dashed border-line-strong bg-stone px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { void imp.take(e.target.files?.[0]); e.target.value = ""; }} />
        <Button size="sm" icon={FileUp} disabled={desk.busy} onClick={() => input.current?.click()}>{copy.importer.button}</Button>
        <span className="text-sm text-muted">{copy.importer.hint}</span>
      </div>
      <p className="mt-1.5 text-xs text-muted">{copy.importer.how}</p>
      {imp.rows ? (
        <div className="mt-2">
          <label htmlFor="import-pick" className="sr-only">{copy.importer.pickLabel}</label>
          <select id="import-pick" defaultValue="" onChange={(e) => { if (e.target.value !== "") imp.pickRow(Number(e.target.value)); }} className="min-h-10 w-full rounded-lg border border-line-strong bg-raised px-2.5 text-[15px] text-ink hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel">
            <option value="" disabled>{copy.importer.pickLabel}</option>
            {imp.rows.map((m, k) => <option key={k} value={k}>{m.date ? `${m.title}, ${m.date}` : m.title}</option>)}
          </select>
        </div>
      ) : null}
      {imp.note ? (
        <p role="status" className={`mt-2 flex flex-wrap items-center gap-2 text-sm ${imp.note.tone === "warn" ? "text-warn" : "text-ink"}`}>
          {imp.note.text}
          {imp.prior ? <Button size="sm" variant="ghost" icon={Undo2} onClick={imp.undo}>{copy.importer.putBack}</Button> : null}
        </p>
      ) : null}
    </div>
  );
}
