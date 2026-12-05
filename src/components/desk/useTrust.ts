"use client";

// Earned autonomy, kept per desk and per person in this browser. The rules live in src/lib/trust/ledger.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { canGraduate, decline, parse, record, turnOff, turnOn, type Ledger, type Outcome } from "@/lib/trust/ledger";
import type { StoredProposal } from "@/lib/data/types";

const EMPTY: Ledger = {};
const key = (ws: string | null, who: string) => `hrid-trust-v1:${ws ?? "none"}:${who}`;

export function useTrust() {
  const desk = useDesk();
  const k = key(desk.workspaceId, desk.actor.id);
  const [state, setState] = useState<{ k: string; ledger: Ledger }>({ k: "", ledger: {} });
  useEffect(() => {
    let l: Ledger = {};
    try { l = parse(localStorage.getItem(k)); } catch { /* private mode */ }
    queueMicrotask(() => setState({ k, ledger: l }));
  }, [k]);
  const ledger = state.k === k ? state.ledger : EMPTY;
  // The latest ledger, so two decisions in quick succession never record over each other.
  const latest = useRef(ledger);
  useEffect(() => { latest.current = ledger; }, [ledger]);
  const save = useCallback((next: Ledger) => {
    latest.current = next;
    try { localStorage.setItem(k, JSON.stringify(next)); } catch { /* private mode */ }
    setState({ k, ledger: next });
  }, [k]);

  /** Record a decision a person made on one proposal. Returns true when it switched that area back to one at a time. */
  const note = useCallback((p: StoredProposal, outcome: Outcome): boolean => {
    if (!canGraduate(p.data)) return false;
    const r = record(latest.current, p.data.hr_function, outcome);
    save(r.ledger);
    return r.dropped;
  }, [save]);

  return {
    ledger,
    note,
    turnOn: (area: string) => save(turnOn(latest.current, area)),
    turnOff: (area: string) => save(turnOff(latest.current, area)),
    decline: (area: string) => save(decline(latest.current, area)),
  };
}
