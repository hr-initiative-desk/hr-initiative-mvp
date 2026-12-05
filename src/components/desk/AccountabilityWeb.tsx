"use client";

// People: the accountability web from the Version 3 mockup. People on the left, open cards on the right, one line per role.
// Built from readable items only (src/lib/people/web.ts), so a colleague never sees sealed cards. Counts are of cards, never a rating.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { useState } from "react";
import { Lock, Network } from "lucide-react";
import { Panel } from "@/ui/kit";
import { buildWeb, ROLE_ORDER, type WebRole } from "@/lib/people/web";
import type { Item } from "@/lib/data/types";
import { copy } from "@/ui/copy";

const ROW = 46;
const STROKE: Record<WebRole, { color: string; width: number; dash?: string; opacity?: number }> = {
  responsible: { color: "var(--laurel)", width: 2.25 },
  approve: { color: "var(--ink)", width: 1.5 },
  support: { color: "var(--ink-body)", width: 1.5, dash: "6 4" },
  consult: { color: "var(--ink-body)", width: 1.5, dash: "2 4" },
  inform: { color: "var(--muted)", width: 1, opacity: 0.6 },
};

function Swatch({ role }: { role: WebRole }) {
  const s = STROKE[role];
  return (
    <svg width="28" height="8" aria-hidden className="shrink-0">
      <line x1="0" y1="4" x2="28" y2="4" stroke={s.color} strokeWidth={s.width} strokeDasharray={s.dash} opacity={s.opacity ?? 1} />
    </svg>
  );
}

export default function AccountabilityWeb({ items }: { items: Item[] }) {
  const web = buildWeb(items);
  const [focus, setFocus] = useState<string | null>(null);
  const on = focus && web.people.some((p) => p.name === focus) ? focus : null;
  const height = Math.max(web.people.length, web.cards.length, 1) * ROW;
  const yPerson = (k: number) => (height - web.people.length * ROW) / 2 + k * ROW + ROW / 2;
  const yCard = (k: number) => (height - web.cards.length * ROW) / 2 + k * ROW + ROW / 2;
  const lit = (person: string) => !on || person === on;
  const rolesText = (id: string) => ROLE_ORDER.map((r) => {
    const names = web.links.filter((l) => l.card === id && l.role === r).map((l) => l.person);
    return names.length ? copy.people.webList(copy.people.webRoles[r], names.join(", ")) : null;
  }).filter(Boolean).join(". ");
  const cardLit = (id: string) => !on || web.links.some((l) => l.person === on && l.card === id);

  return (
    <Panel title={copy.people.web} icon={Network} id="web" meta={on ? <button className="text-sm font-semibold text-laurel-ink cursor-pointer underline-offset-2 hover:underline active:text-ink" onClick={() => setFocus(null)}>{copy.people.webClear}</button> : undefined}>
      <p className="mb-3 text-sm text-muted">{copy.people.webNote}</p>
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted" aria-label={copy.people.web}>
        {ROLE_ORDER.map((r) => <li key={r} className="flex items-center gap-1.5"><Swatch role={r} />{copy.people.webRoles[r]}</li>)}
      </ul>
      {web.links.length === 0 ? <DeskEmpty>{items.some((i) => i.status !== "done") ? copy.people.webNoNames : copy.people.webEmpty}</DeskEmpty> : (
        <>
          {/* Drawn web (tablet and up). The lines are decoration for the lists beside them, which carry the same facts as text. */}
          <div className="hidden grid-cols-[minmax(0,11rem)_minmax(3rem,1fr)_minmax(0,15rem)] sm:grid" style={{ height }}>
            <ul className="relative">
              {web.people.map((p, k) => (
                <li key={p.name} className="absolute right-0 flex w-full items-center justify-end gap-2" style={{ top: yPerson(k) - ROW / 2, height: ROW }}>
                  <button
                    onClick={() => setFocus(on === p.name ? null : p.name)}
                    aria-pressed={on === p.name}
                    title={copy.people.webTrace(p.name)}
                    className={`flex min-h-9 items-center gap-2 rounded-lg border px-2 text-right text-sm transition-colors ${on === p.name ? "border-laurel/40 bg-laurel-soft font-semibold text-ink" : "border-transparent hover:bg-stone"} ${on && on !== p.name ? "text-muted" : "text-ink"}`}
                  >
                    <span className="truncate">{p.name}</span>
                    <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-laurel text-xs font-semibold tabular-nums text-laurel-ink">{p.cards}</span>
                    <span className="sr-only">, {copy.people.webCards(p.cards)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" width="100%" height={height} className="block overflow-visible" aria-hidden>
              {web.links.map((l, k) => {
                const a = yPerson(web.people.findIndex((p) => p.name === l.person));
                const b = yCard(web.cards.findIndex((c) => c.id === l.card));
                const s = STROKE[l.role];
                const show = lit(l.person);
                return (
                  <path
                    key={k}
                    d={`M 2 ${a} C 50 ${a}, 50 ${b}, 98 ${b}`}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={s.width}
                    strokeDasharray={s.dash}
                    vectorEffect="non-scaling-stroke"
                    opacity={show ? (s.opacity ?? 0.9) : 0.08}
                    className="transition-opacity duration-300 motion-reduce:transition-none"
                  />
                );
              })}
            </svg>
            <ul className="relative">
              {web.cards.map((c, k) => (
                <li key={c.id} className="absolute left-0 flex w-full items-center gap-2" style={{ top: yCard(k) - ROW / 2, height: ROW }}>
                  <span aria-hidden className={`size-3 shrink-0 rounded-[2px] transition-opacity motion-reduce:transition-none ${c.sealed ? "bg-porphyry" : "bg-laurel"} ${cardLit(c.id) ? "" : "opacity-25"}`} />
                  <span className={`line-clamp-2 text-sm leading-snug ${!cardLit(c.id) ? "text-muted" : c.sealed ? "text-porphyry" : "text-ink"}`}>
                    {c.sealed ? <><Lock size={12} aria-hidden className="mr-1 inline align-[-1px]" /><span className="sr-only">{copy.people.webSealed}: </span></> : null}{c.title}
                    {/* The lines are drawn, so the roles are also given as text for screen readers. */}
                    <span className="sr-only">. {rolesText(c.id)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          {/* Phone: the same facts as a list. */}
          <ul className="flex flex-col divide-y divide-line sm:hidden">
            {web.cards.map((c) => (
              <li key={c.id} className="py-2.5">
                <p className={`font-semibold leading-snug ${c.sealed ? "text-porphyry" : "text-ink"}`}>{c.sealed ? <Lock size={14} aria-hidden className="mr-1 inline align-[-2px]" /> : null}{c.title}</p>
                <ul className="mt-1 flex flex-col gap-0.5">
                  {ROLE_ORDER.map((r) => {
                    const names = web.links.filter((l) => l.card === c.id && l.role === r).map((l) => l.person);
                    return names.length ? <li key={r} className="flex items-center gap-2 text-sm text-muted"><Swatch role={r} />{copy.people.webList(copy.people.webRoles[r], names.join(", "))}</li> : null;
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
