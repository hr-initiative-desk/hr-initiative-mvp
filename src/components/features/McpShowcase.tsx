"use client";

// The MCP showcase on /features: the desk's real tools, the slash command workflows, and things to say in Claude, each
// with a copy button so a live demo can paste them. Names match src/lib/mcp/server.ts and prompts/mcp-workflows.md.
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Slash, Wrench } from "lucide-react";
import { features as F } from "@/ui/copy/features";

const M = F.mcp;

function CopyLine({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const press = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 1600);
    } catch { /* clipboard blocked: the text is on screen to select */ }
  };
  return (
    <li className="ft-say">
      <q>{text}</q>
      <button type="button" className="ft-copy" aria-label={M.copyLabel(text)} onClick={press} data-done={done ? "" : undefined}>
        {done ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}<span>{done ? M.copied : M.copy}</span>
      </button>
      <span className="sr-only" aria-live="polite">{done ? M.copied : ""}</span>
    </li>
  );
}

export function McpShowcase() {
  return (
    <section aria-labelledby="mcp-title" className="wl-rv py-12" data-testid="feature-mcp">
      <h2 id="mcp-title" className="font-display text-[clamp(24px,2.6vw,34px)] font-bold text-ink">{M.title}<span className="text-laurel">.</span></h2>
      <p className="mt-2 mb-6 max-w-[62ch] text-lg text-ink-body">{M.lede}</p>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-line bg-raised p-5 shadow-1">
          <h3 className="text-lg font-bold text-ink">{M.promptsHead}</h3>
          <ul className="mt-3 grid gap-2">{M.prompts.map((p) => <CopyLine key={p} text={p} />)}</ul>
        </div>
        <div className="grid gap-5">
          <div className="rounded-xl border border-line bg-raised p-5 shadow-1">
            <h3 className="text-lg font-bold text-ink">{M.toolsHead}</h3>
            <ul className="mt-3 grid gap-2.5">
              {M.tools.map((t) => <li key={t.name} className="ft-tool-row"><code><Wrench size={12} aria-hidden />{t.name}</code><span>{t.body}</span></li>)}
            </ul>
          </div>
          <div className="rounded-xl border border-line bg-raised p-5 shadow-1">
            <h3 className="text-lg font-bold text-ink">{M.workflowsHead}</h3>
            <p className="mt-1 text-sm text-muted">{M.workflowsNote}</p>
            <ul className="mt-3 grid gap-2.5">
              {M.workflows.map((t) => <li key={t.name} className="ft-tool-row"><code><Slash size={12} aria-hidden />{t.name}</code><span>{t.body}</span></li>)}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
