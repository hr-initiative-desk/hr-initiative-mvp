// Server only. The model a signed-in person picked in Settings, for this request only. The browser sends its picks in the x-ai-models header;
// they are cleaned against the pickable list, ignored for guests (guests always get the default model), and carried by AsyncLocalStorage
// so the five AI features read them without new parameters. A request with no picks uses the defaults and the AI_MODEL_* env overrides.
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { cleanPrefs, modelFor, type Feature } from "./models";

const store = new AsyncLocalStorage<Partial<Record<Feature, string>>>();

export function prefsFromHeader(raw: string | null): Partial<Record<Feature, string>> {
  if (!raw || raw.length > 600) return {};
  try { return cleanPrefs(JSON.parse(raw)); } catch { return {}; }
}

/** Call once per request, after sign-in is known. Applies to the rest of this request's async work. */
export function enterModels(req: Request, signedIn: boolean): void {
  store.enterWith(signedIn ? prefsFromHeader(req.headers.get("x-ai-models")) : {});
}

/** The model for a feature on this request: the person's pick, else the default or env override. */
export const pickModel = (feature: Feature): string => store.getStore()?.[feature] ?? modelFor(feature);
