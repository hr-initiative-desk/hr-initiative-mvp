"use client";

// The agentic dial's setting, remembered per person in this browser. One shared store, so the dial in the top bar
// and every proposal card move together. The rules live in src/lib/agentic/level.ts.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { DEFAULT_LEVEL, toLevel, type Level } from "@/lib/agentic/level";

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
    const level = toLevel(saved);
    // An old or aliased value ("auto", "Line up") is read as its stop and written back in the current form, so it sticks.
    if (level && saved !== level) { try { localStorage.setItem(key(who), level); } catch { /* blocked storage */ } }
    set({ who, level: level ?? DEFAULT_LEVEL });
  }, [who]);
  // Another tab, the Sprig pop-out or the /sprig app moved the dial: follow it here too, so no window walks or holds
  // under a level the person already changed somewhere else.
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== key(who)) return;
      const level = toLevel(e.newValue);
      if (level && (state.who !== who || state.level !== level)) set({ who, level });
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [who]);
  const setLevel = useCallback((level: Level) => {
    try { localStorage.setItem(key(who), level); } catch { /* blocked storage: works for this visit */ }
    set({ who, level });
  }, [who]);
  // loaded: this person's saved level has been read (until then `level` is the default), so a one-time action can wait for it.
  return { level: s.level, setLevel, loaded: s.who === who };
}
