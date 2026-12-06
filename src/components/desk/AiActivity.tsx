"use client";

// "What the AI did": each AI call this person made, which reader answered, what the sensitivity net caught,
// and what people did with the proposals since (live from the desk). Counts only, never text.
import { useEffect, useState } from "react";
import { Bot, FileSignature, FileText, MailCheck, Plug, RefreshCcw, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useDesk, type McpCall } from "@/components/desk/DeskProvider";
import { useAiLog } from "@/components/desk/aiLog";
import { outcomes, totals, type Kind } from "@/lib/ai/activity";
import { Chip, Empty, IconTile, Panel, type Hue } from "@/ui/kit";
import { clock } from "@/ui/format";
import { aiActivity as c } from "@/ui/copy/aiActivity";
import { connect as cc } from "@/ui/copy/connect";

const ICON: Record<Kind, LucideIcon> = { read: FileText, sync: RefreshCcw, agent: Bot, followup: MailCheck, document: FileSignature };
// Each kind of AI work wears its own warm tile; a failed call is clay, beside its "failed" chip.
const HUE: Record<Kind, Hue> = { read: "sky", sync: "moss", agent: "leaf", followup: "sun", document: "plum" };

export default function AiActivity({ limit = 8 }: { limit?: number }) {
  const desk = useDesk();
  const log = useAiLog(desk.aiScope);
  const waiting = new Set(desk.proposals.map((p) => p.id));
  const onBoard = new Set(desk.items.map((i) => i.proposalId).filter((x): x is string => !!x));
  const t = totals(log);
  // Calls from connected apps (Claude, ChatGPT) are logged on the server (convex/mcp.ts), counts only, and shown here too.
  const api = desk.live?.connect ?? null;
  const [calls, setCalls] = useState<McpCall[]>([]);
  useEffect(() => {
    if (!api) return;
    const pull = () => { void api.calls().then(setCalls, () => undefined); };
    queueMicrotask(pull);
    const timer = setInterval(pull, 30_000);
    return () => clearInterval(timer);
  }, [api]);
  type Row = { at: string; local?: (typeof log)[number]; app?: McpCall };
  const rows: Row[] = [...log.map((e) => ({ at: e.at, local: e })), ...calls.map((k) => ({ at: k.at, app: k }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
  return (
    <Panel title={c.title} icon={Bot} id="ai-activity" meta={log.length + calls.length ? c.calls(t.calls + calls.length) : undefined}>
      <p className="mb-3 text-sm text-muted">{c.intro}{log.length ? ` ${c.totals(t.sealed, t.fellBack)}` : ""}</p>
      {rows.length === 0 ? <Empty>{c.empty}</Empty> : (
        <ol className="grid gap-2">
          {rows.map(({ local: e, app: k }) => {
            if (k) return (
              <li key={`app-${k.id}`} className="icon-tile-hover grid grid-cols-[36px_minmax(0,1fr)] gap-3 rounded-lg border border-line bg-raised px-3 py-2.5 transition-colors duration-150 hover:border-line-strong">
                <IconTile size="lg" icon={k.ok ? Plug : TriangleAlert} hue={k.ok ? "iris" : "clay"} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-ink">
                    <span className="font-semibold">{cc.tool[k.tool] ?? k.tool}</span>
                    <span className="text-sm text-muted">{cc.by(k.app)}</span>
                    <span className="ml-auto text-xs text-muted"><time dateTime={k.at}>{clock(k.at)}</time></span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">{k.ok ? <Chip>{cc.results(k.count)}</Chip> : <Chip tone="warn">{c.failed}</Chip>}</div>
                </div>
              </li>
            );
            if (!e) return null;
            const Icon = e.ok ? ICON[e.kind] : TriangleAlert;
            const o = outcomes(e, waiting, onBoard);
            const said = desk.loaded ? c.outcome(o.onBoard, o.waiting, o.gone) : "";
            return (
              <li key={e.id} className="icon-tile-hover grid grid-cols-[36px_minmax(0,1fr)] gap-3 rounded-lg border border-line bg-raised px-3 py-2.5 transition-colors duration-150 hover:border-line-strong">
                <IconTile size="lg" icon={Icon} hue={e.ok ? HUE[e.kind] : "clay"} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-2 text-ink">
                    <span className="font-semibold">{c.kind[e.kind]}</span>
                    {e.by ? <span className="text-sm text-muted">{c.with(c.by[e.by])}</span> : null}
                    <span className="ml-auto text-xs text-muted"><time dateTime={e.at}>{clock(e.at)}</time>, {c.seconds(e.ms)}</span>
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {!e.ok ? <Chip tone="warn">{c.failed}</Chip> : null}
                    {e.fellBack ? <Chip tone="warn">{c.fellBack}</Chip> : null}
                    {e.found !== undefined ? <Chip>{e.kind === "followup" ? c.drafts(e.found) : e.kind === "document" ? c.values(e.found) : c.found(e.found)}</Chip> : null}
                    {e.sealed ? <Chip tone="seal">{c.sealed(e.sealed)}</Chip> : null}
                    {e.flagged ? <Chip tone="warn">{c.flagged(e.flagged)}</Chip> : null}
                    {e.steps !== undefined ? <Chip>{c.steps(e.steps)}</Chip> : null}
                  </div>
                  {said ? <p className="mt-1.5 text-sm text-ink-body">{said}</p> : null}
                  {e.kind === "agent" && e.ok ? <p className="mt-1.5 text-sm text-ink-body">{c.agentNote}</p> : null}
                  {e.kind === "followup" && e.ok ? <p className="mt-1.5 text-sm text-ink-body">{c.followupNote}</p> : null}
                  {e.kind === "document" && e.ok ? <p className="mt-1.5 text-sm text-ink-body">{c.documentNote}</p> : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
