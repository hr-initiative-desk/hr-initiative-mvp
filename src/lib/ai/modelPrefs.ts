// Browser side of the model picker: which model this person picked for each AI feature, kept in this browser (like saved views)
// and sent with each AI request in the x-ai-models header. The server cleans it and ignores it for guests. Nothing here is a secret.
import { cleanPrefs, type Feature } from "./models";

const KEY = "hrid.aiModels.v1";
export type Prefs = Partial<Record<Feature, string>>;

export function readPrefs(): Prefs {
  if (typeof window === "undefined") return {};
  try { return cleanPrefs(JSON.parse(window.localStorage.getItem(KEY) ?? "{}")); } catch { return {}; }
}

/** Sets or clears (model null) one feature's pick, and tells open panels. */
export function writePref(feature: Feature, model: string | null): Prefs {
  const next = { ...readPrefs() };
  if (model) next[feature] = model; else delete next[feature];
  try { window.localStorage.setItem(KEY, JSON.stringify(cleanPrefs(next))); } catch { /* private mode: the pick lasts until reload */ }
  window.dispatchEvent(new Event("hrid-ai-models"));
  return cleanPrefs(next);
}

/** Request headers for an AI call: JSON content type, plus the picks when there are any. */
export function aiHeaders(): Record<string, string> {
  const p = readPrefs();
  return Object.keys(p).length ? { "content-type": "application/json", "x-ai-models": JSON.stringify(p) } : { "content-type": "application/json" };
}
