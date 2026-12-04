// Local adapter: in-memory, optionally persisted to a Storage (localStorage in the browser). Enforces Repo rules in code.
import type { Repo } from "./repo";

export type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/** Create a repo. With `storage`, state is loaded from and saved to `key` after every write. */
export function createLocalRepo(opts: { storage?: KV; key?: string; now?: () => string; id?: () => string } = {}): Repo {
  void opts;
  throw new Error("not implemented");
}
