"use client";

// The AI activity log for one person on one desk, kept in this browser. Rules and shape: src/lib/ai/activity.ts.
import { useSyncExternalStore } from "react";
import { append, parseLog, type Entry } from "@/lib/ai/activity";

const EVENT = "hrid:ai-log";
export const logKey = (scope: string) => `hrid-ai-log-v1:${scope}`;

export function writeAiLog(scope: string, e: Omit<Entry, "id" | "at">) {
  try {
    const k = logKey(scope);
    const entry: Entry = { ...e, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString() };
    localStorage.setItem(k, JSON.stringify(append(parseLog(localStorage.getItem(k)), entry)));
    window.dispatchEvent(new Event(EVENT));
  } catch { /* private mode: the log is a convenience, never a gate */ }
}

// One cached snapshot per scope, so React gets the same array until the stored log changes.
const cache = new Map<string, { raw: string | null; list: Entry[] }>();
const read = (scope: string) => {
  let raw: string | null = null;
  try { raw = localStorage.getItem(logKey(scope)); } catch { /* private mode */ }
  const hit = cache.get(scope);
  if (hit && hit.raw === raw) return hit.list;
  const list = parseLog(raw);
  cache.set(scope, { raw, list });
  return list;
};
const EMPTY: Entry[] = [];

export function useAiLog(scope: string): Entry[] {
  return useSyncExternalStore(
    (cb) => { window.addEventListener(EVENT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", cb); }; },
    () => read(scope),
    () => EMPTY,
  );
}
