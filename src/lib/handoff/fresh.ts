// New arrivals in Needs your yes. The desk compares each snapshot of open proposals with the one before; ids that were not
// there before arrived just now (a read, a meeting source, the live room, a hand-added item, the desk MCP). The first
// snapshot for a viewer is the baseline, so nothing is "new" just because the page loaded or "Viewing as" changed.

export type Seen = { scope: string; ids: Set<string> } | null;

/** The ids that arrived since the last snapshot, and the snapshot to keep. */
export function arrivals(prev: Seen, scope: string, ids: readonly string[]): { added: string[]; next: Seen } {
  const next = { scope, ids: new Set(ids) };
  if (!prev || prev.scope !== scope) return { added: [], next };
  return { added: ids.filter((id) => !prev.ids.has(id)), next };
}

/** Sort for Needs your yes: new first (newest arrival first), then ready (Line up), then the order they were made. Stable. */
export function arrivalOrder<T extends { id: string }>(list: readonly T[], fresh: ReadonlyMap<string, number>, ready: ReadonlySet<string>): T[] {
  return list
    .map((p, k) => ({ p, k }))
    .sort((a, b) => {
      const fa = fresh.get(a.p.id), fb = fresh.get(b.p.id);
      if ((fa !== undefined) !== (fb !== undefined)) return fa !== undefined ? -1 : 1;
      if (fa !== undefined && fb !== undefined && fa !== fb) return fb - fa;
      const ra = ready.has(a.p.id), rb = ready.has(b.p.id);
      if (ra !== rb) return ra ? -1 : 1;
      return a.k - b.k;
    })
    .map((x) => x.p);
}
