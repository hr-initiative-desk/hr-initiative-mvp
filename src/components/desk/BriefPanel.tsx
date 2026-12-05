"use client";

// The Monday brief: built from the shareable list only, held here for a person to copy. Never sent by the app.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCopy, Newspaper, Square, Volume2 } from "lucide-react";
import { useVoice } from "@/components/desk/useVoice";
import { briefSpeech } from "@/lib/voice/script";
import { useDesk } from "@/components/desk/DeskProvider";
import { buildBrief, briefText, type BriefLine } from "@/lib/brief/brief";
import { todayLabel } from "@/lib/greeting/greeting";
import { shortDate } from "@/ui/format";
import { Button, Panel } from "@/ui/kit";
import { copy } from "@/ui/copy";

export default function BriefPanel({ now }: { now: Date }) {
  const desk = useDesk();
  const [copied, setCopied] = useState(false);
  const voice = useVoice();
  const speaking = voice.state !== "idle";
  const brief = useMemo(() => buildBrief(desk.shareableItems, now), [desk.shareableItems, now]);
  const sections: [string, BriefLine[]][] = [
    [copy.brief.overdue, brief.overdue], [copy.brief.dueThisWeek, brief.dueThisWeek],
    [copy.brief.inProgress, brief.inProgress], [copy.brief.noOwner, brief.noOwner],
  ];
  const any = desk.shareableItems.length > 0;
  return (
    <Panel title={copy.brief.title} icon={Newspaper} id="brief" meta={any ? copy.brief.textCounts(brief.counts.open, brief.counts.inProgress, brief.counts.done) : undefined}>
      <p className="mb-3 text-sm text-muted">{copy.brief.note}</p>
      {!any ? <DeskEmpty>{copy.brief.empty}</DeskEmpty> : (
        <>
          <div className="flex flex-col gap-3">
            {sections.filter(([, l]) => l.length).map(([h, ls]) => (
              <div key={h}>
                <h3 className="text-sm font-bold text-ink">{h}</h3>
                <ul className="mt-1 flex flex-col gap-0.5 text-sm">
                  {ls.slice(0, 5).map((l) => (
                    <li key={l.id}>
                      <Link href="/work" className="text-ink-body underline-offset-2 hover:underline">{l.title.replace(/[.\s]+$/, "")}</Link>
                      <span className="text-muted">{l.owner ? `, ${l.owner}` : ""}{l.due ? `, ${shortDate(l.due)}` : ""}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button icon={ClipboardCopy} size="sm" onClick={async () => {
              try { await navigator.clipboard.writeText(briefText(brief, todayLabel(now))); setCopied(true); setTimeout(() => setCopied(false), 3000); } catch { setCopied(false); }
            }}>{copy.brief.copy}</Button>
            {speaking ? (
              <Button size="sm" icon={Square} onClick={voice.stop} data-state={voice.state} className="border-ok! bg-ok-soft! text-ok! hover:brightness-95">
                {voice.state === "loading" ? copy.voice.loading : `${copy.voice.speaking}, ${voice.source ? copy.voice.source[voice.source] : ""}`}. {copy.voice.stop}
              </Button>
            ) : (
              <Button size="sm" icon={Volume2} onClick={() => { const s = briefSpeech(brief, todayLabel(now)); if (s.ok) void voice.speak(s.text); }}>{copy.voice.readBrief}</Button>
            )}
            <span role="status" className="text-sm text-warn empty:hidden">{voice.note ?? ""}</span>
            {copied ? <span role="status" className="text-sm text-ok">{copy.brief.copied}</span> : null}
          </div>
        </>
      )}
    </Panel>
  );
}
