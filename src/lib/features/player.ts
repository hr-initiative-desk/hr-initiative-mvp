// The feature player's rules, kept pure so they are tested exactly. A scene has n steps; it plays forward on a timer
// and stops on the last step (it never loops on its own, so a person can read the end). Reduced motion never starts it.
import { features, type FeatureId } from "@/ui/copy/features";

export const STEP_MS = 3200;

export type Player = { step: number; playing: boolean };

/** Where a scene opens: step 0, playing unless the visitor asked for reduced motion. */
export function open(still: boolean): Player { return { step: 0, playing: !still }; }

/** One timer tick: forward one step, and stop on the last one. */
export function tick(p: Player, n: number): Player {
  if (!p.playing) return p;
  const step = Math.min(p.step + 1, n - 1);
  return { step, playing: step < n - 1 };
}

/** A press on a step, Previous or Next pauses the player, so the person keeps control. */
export function go(p: Player, to: number, n: number): Player { return { step: Math.max(0, Math.min(n - 1, to)), playing: false }; }

/** Play from where it is, or from the start when it already reached the end. */
export function resume(p: Player, n: number, still: boolean): Player {
  if (still) return p;
  return { step: p.step >= n - 1 ? 0 : p.step, playing: true };
}

/** The feature a hash names (#mcp opens the MCP card), or null. */
export function fromHash(hash: string): FeatureId | null {
  const id = hash.replace(/^#/, "");
  return features.list.some((f) => f.id === id) ? (id as FeatureId) : null;
}
