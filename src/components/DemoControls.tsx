"use client";

// "Load the demo desk": fills the board with the fictional open enrollment kickoff through the normal Repo methods.
// Guests can also open /?demo=1 to land on a filled desk (for showcase links and recordings).
import { useEffect, useRef, useState } from "react";
import type { Repo } from "@/lib/data/repo";
import { loadDemo, type DemoResult } from "@/lib/demo/load";
import { copy } from "@/ui/copy";

const btn = "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel disabled:opacity-50";

function SparkIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-[18px] w-[18px] fill-none stroke-current" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M6.3 17.7l2.8-2.8M14.9 9.1l2.8-2.8" />
    </svg>
  );
}

export default function DemoControls({ repo, actor, workspaceId, onDone, autoLoad = false, primary = false }: {
  repo: Repo | null; actor: string; workspaceId: string | null;
  onDone(r: DemoResult | null, error?: string): void;
  /** Load once on mount when the URL asks for it (?demo=1). */
  autoLoad?: boolean;
  primary?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  async function run() {
    if (!repo || !workspaceId || busy) return;
    setBusy(true);
    try { onDone(await loadDemo(repo, actor, workspaceId)); }
    catch { onDone(null, copy.demo.failed); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    if (!autoLoad || ran.current || !repo || !workspaceId) return;
    ran.current = true;
    queueMicrotask(() => { void run(); });
    // run reads the latest props; this effect only decides when to fire once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad, repo, workspaceId]);

  return (
    <button
      type="button"
      className={`${btn} ${primary ? "border-ink bg-ink text-surface hover:opacity-90" : "border-line bg-raised text-ink hover:bg-stone"}`}
      disabled={busy || !repo || !workspaceId}
      onClick={run}
    >
      <SparkIcon />
      {busy ? copy.demo.loading : copy.demo.load}
    </button>
  );
}

/** True when the page was opened with ?demo=1. */
export function wantsDemo(): boolean {
  try { return new URLSearchParams(window.location.search).get("demo") === "1"; } catch { return false; }
}
