"use client";

// The Monday brief: built from the shareable list only, held here for a person to copy, print or hear. The app emails it only when a desk owner turns that on in Settings (BriefEmailPanel).
// On Today it is a front-page teaser (masthead, lead headline, three numbers); "Open the full brief" unfolds the broadsheet.
// Two small leaves flank the masthead (the Sprig theme) and rustle when the front page is hovered.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, ClipboardCopy, Newspaper, Printer, Square, Volume2 } from "lucide-react";
import { useVoice } from "@/components/desk/useVoice";
import { briefSpeech } from "@/lib/voice/script";
import { useDesk } from "@/components/desk/DeskProvider";
import Broadsheet, { storyFacts, TONE } from "@/components/desk/Broadsheet";
import { briefText } from "@/lib/brief/brief";
import { buildEdition } from "@/lib/brief/edition";
import { todayLabel } from "@/lib/greeting/greeting";
import BriefStats from "@/components/desk/BriefStats";
import type { BriefFilter } from "@/lib/brief/filter";
import { Button, Chip, Leaf, Panel } from "@/ui/kit";
import { copy } from "@/ui/copy";
import { landOn } from "@/lib/land/land";

const p = copy.brief.paper;

export default function BriefPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  const voice = useVoice();
  const speaking = voice.state !== "idle";
  const edition = useMemo(() => buildEdition(desk.shareableItems, now), [desk.shareableItems, now]);
  const brief = edition.brief;
  const date = todayLabel(now);
  const any = edition.total > 0;
  const router = useRouter();
  // A tapped number opens Work showing exactly the cards it counted: every project, that status, the paper closed.
  const go = (k: BriefFilter) => { desk.setProject(null); desk.setWorkFilter(k); setOpen(false); landOn({ id: "work-filter", kind: "element" }); router.push("/work"); };

  // The same three controls sit on the card and on the paper, so the voice and the copy note are shared.
  const actions = (where: "card" | "paper") => (
    <>
      <Button icon={ClipboardCopy} size="sm" onClick={async () => {
        try { await navigator.clipboard.writeText(briefText(brief, date)); setCopied(true); setTimeout(() => setCopied(false), 3000); } catch { setCopied(false); }
      }}>{copy.brief.copy}</Button>
      {speaking ? (
        <Button size="sm" icon={Square} onClick={voice.stop} data-state={voice.state} className="border-ok! bg-ok-soft! text-ok! hover:brightness-95">
          {voice.state === "loading" ? copy.voice.loading : `${copy.voice.speaking}, ${voice.source ? copy.voice.source[voice.source] : ""}`}. {copy.voice.stop}
        </Button>
      ) : (
        <Button size="sm" icon={Volume2} onClick={() => { const s = briefSpeech(brief, date); if (s.ok) void voice.speak(s.text); }}>{copy.voice.readBrief}</Button>
      )}
      {where === "paper" ? <Button size="sm" icon={Printer} onClick={() => window.print()}>{p.print}</Button> : null}
      <span role="status" className="text-sm text-warn empty:hidden">{voice.note ?? ""}</span>
      {copied ? <span role="status" className="text-sm text-ok">{copy.brief.copied}</span> : null}
    </>
  );

  return (
    <Panel title={copy.brief.title} icon={Newspaper} id="brief" meta={any ? copy.brief.textCounts(brief.counts.open, brief.counts.inProgress, brief.counts.done) : undefined}>
      {!any ? <DeskEmpty>{copy.brief.empty}</DeskEmpty> : (
        <>
          <div className="brief-front rounded-xl border border-line bg-surface px-4 pt-3 pb-4">
            <div aria-hidden className="h-[3px] border-y border-ink" />
            <p className="flex items-center justify-center gap-2 py-2 text-center font-display text-[1.6rem] leading-none font-bold text-ink">
              <Leaf className="brief-leaf" data-side="l" /><span>{p.masthead}</span><Leaf className="brief-leaf" data-side="r" />
            </p>
            <div aria-hidden className="h-px bg-ink" />
            <p className="pt-1.5 text-center text-xs font-semibold tracking-[.08em] text-muted uppercase">{p.edition(date)}</p>
            {edition.lead ? (
              <div className="mt-3">
                <button type="button" onClick={() => desk.openItem(edition.lead!.id)} title={p.openCard(edition.lead.title)}
                  className="line-clamp-3 cursor-pointer text-left font-display text-xl leading-snug font-bold text-ink transition-colors duration-150 hover:text-laurel-ink">
                  {edition.lead.title}
                </button>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <Chip tone={TONE[edition.lead.kicker]}>{p.kicker[edition.lead.kicker]}</Chip>
                </div>
                <p className="mt-1.5 text-sm text-ink-body">{storyFacts(edition.lead)}</p>
              </div>
            ) : null}
            <BriefStats numbers={edition.numbers} keys={["overdue", "dueThisWeek", "noOwner"]} size="sm" onPick={go} label={p.numbers} className="mt-3 grid-cols-3" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" icon={BookOpen} onClick={() => setOpen(true)} aria-haspopup="dialog">{p.open}</Button>
            {open ? null : actions("card")}
          </div>
          <p className="mt-3 text-xs text-muted">{copy.brief.note}</p>
          <Broadsheet open={open} onClose={() => setOpen(false)} edition={edition} dateLabel={date} actions={actions("paper")} onPick={go} />
        </>
      )}
    </Panel>
  );
}
