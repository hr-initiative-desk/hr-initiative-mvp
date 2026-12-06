"use client";

// The agentic dial's setting, remembered per person in this browser. One shared store, so the dial in the top bar
// and every proposal card move together. The rules live in src/lib/agentic/level.ts.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { DEFAULT_LEVEL, isLevel, type Level } from "@/lib/agentic/level";

const key = (who: string) => `hrid-agentic-v1:${who}`;
let state: { who: string; level: Level } = { who: "", level: DEFAULT_LEVEL };
const subs = new Set<() => void>();
const set = (next: typeof state) => { state = next; subs.forEach((f) => f()); };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const SERVER = state;

export function useAgentic() {
  const desk = useDesk();
  const who = desk.actor.id;
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER);
  useEffect(() => {
    if (state.who === who) return;
    let saved: unknown = null;
    try { saved = localStorage.getItem(key(who)); } catch { /* blocked storage: the default for this visit */ }
    set({ who, level: isLevel(saved) ? saved : DEFAULT_LEVEL });
  }, [who]);
  const setLevel = useCallback((level: Level) => {
    try { localStorage.setItem(key(who), level); } catch { /* blocked storage: works for this visit */ }
    set({ who, level });
  }, [who]);
  // loaded: this person's saved level has been read (until then `level` is the default), so a one-time action can wait for it.
  return { level: s.level, setLevel, loaded: s.who === who };
}
