"use client";

// People: the accountability web from the Version 3 mockup. People on the left, open cards on the right, one line per role.
// Two views of the same data (Mo, Dec 5): the drawn Web, and a RACI table (cards by people, one letter per role) for anyone
// who finds the web too busy once it fills up. Each role has its own hue, line pattern and letter, so color is never the only cue.
// Built from readable items only (src/lib/people/web.ts), so a colleague never sees sealed cards. Counts are of cards, never a rating.
import { DeskEmpty } from "@/components/desk/DeskEmpty";
import { useEffect, useState } from "react";
import { Lock, Network, Table2 } from "lucide-react";
import { Panel } from "@/ui/kit";
import Avatar from "@/components/desk/Avatar";
import { useAvatarImage } from "@/components/desk/TeamPanel";
import { useDesk } from "@/components/desk/DeskProvider";
import { profileFor } from "@/lib/people/profiles";
import { profiles as pc } from "@/ui/copy/profiles";
import { buildWeb, ROLE_ORDER, type WebRole } from "@/lib/people/web";
import type { Item } from "@/lib/data/types";
import { copy } from "@/ui/copy";

const ROW = 46;
const STROKE: Record<WebRole, { color: string; width: number; dash?: string; opacity?: number }> = {
  responsible: { color: "var(--role-r-mark)", width: 2.5 },
  approve: { color: "var(--role-a-mark)", width: 2 },
  support: { color: "var(--role-s-mark)", width: 1.75, dash: "7 4" },
  consult: { color: "var(--role-c-mark)", width: 1.75, dash: "2 4" },
  inform: { color: "var(--role-i-mark)", width: 1.25, dash: "1 6", opacity: 0.8 },
};
/** The letter chip for a role: tint plus ink (contrast checked in tokens.contrast.test.ts). */
const CHIP: Record<WebRole, string> = {
  responsible: "bg-role-r text-role-r-ink", approve: "bg-role-a text-role-a-ink", support: "bg-role-s text-role-s-ink", consult: "bg-role-c text-role-c-ink", inform: "bg-role-i text-role-i-ink",
};
type View = "web" | "table";
const VIEW_KEY = "hrid-web-view";

function Letter({ role, className = "" }: { role: WebRole; className?: string }) {
  return <span aria-hidden className={`inline-grid size-6 place-items-center rounded-[2px] text-xs font-bold ${CHIP[role]} ${className}`}>{pc.letters[role]}</span>;
}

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
  const desk = useDesk();
  const imageOf = useAvatarImage();
  const [focus, setFocus] = useState<string | null>(null);
  const [view, setViewRaw] = useState<View>("web");
  // The last view picked stays picked (this browser only).
  useEffect(() => { try { if (localStorage.getItem(VIEW_KEY) === "table") queueMicrotask(() => setViewRaw("table")); } catch { /* private mode */ } }, []);
  const setView = (v: View) => { setViewRaw(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };
  const perRole = (r: WebRole) => web.links.filter((l) => l.role === r).length;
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
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={pc.views} className="inline-flex gap-1 rounded-lg border border-line bg-stone p-1">
          {([["web", pc.viewWeb, Network], ["table", pc.viewTable, Table2]] as const).map(([v, label, Icon]) => (
            <button key={v} role="tab" id={`webview-${v}`} aria-selected={view === v} aria-controls={`webview-${v}-panel`} tabIndex={view === v ? 0 : -1} onClick={() => setView(v)}
              onKeyDown={(e) => {
                // WAI-ARIA tabs: arrows, Home and End move between the two views.
                if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
                e.preventDefault();
                const next: View = e.key === "Home" ? "web" : e.key === "End" ? "table" : view === "web" ? "table" : "web";
                setView(next);
                document.getElementById(`webview-${next}`)?.focus();
              }}
              className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-sm font-semibold transition-colors duration-150 ${view === v ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-transparent text-ink-body hover:bg-raised active:bg-stone-2"}`}>
              <Icon size={16} aria-hidden />{label}
            </button>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm text-ink-body" aria-label={copy.people.web}>
          {ROLE_ORDER.map((r) => (
            <li key={r} className="flex items-center gap-1.5">
              <Letter role={r} />{view === "web" ? <Swatch role={r} /> : null}{copy.people.webRoles[r]}
              <span className="text-muted tabular-nums">{perRole(r)}</span>
            </li>
          ))}
        </ul>
      </div>
      <div role="tabpanel" id={`webview-${view}-panel`} aria-labelledby={`webview-${view}`}>
      {web.links.length === 0 ? <DeskEmpty>{items.some((i) => i.status !== "done") ? copy.people.webNoNames : copy.people.webEmpty}</DeskEmpty> : view === "table" ? (
          <RaciTable web={web} imageOf={(n) => imageOf(n, profileFor(desk.profiles, n))} titleOf={(n) => profileFor(desk.profiles, n)?.title ?? null} open={desk.openItem} />
      ) : (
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
                    <Avatar name={p.name} image={imageOf(p.name, profileFor(desk.profiles, p.name))} size={26} />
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
      </div>
    </Panel>
  );
}

/** The RACI table: one row per open card, one column per person, a letter where they are named. Same facts as the web. */
function RaciTable({ web, imageOf, titleOf, open }: { web: ReturnType<typeof buildWeb>; imageOf: (n: string) => string | null; titleOf: (n: string) => string | null; open: (id: string) => void }) {
  const roleOf = (card: string, person: string) => web.links.find((l) => l.card === card && l.person === person)?.role ?? null;
  return (
    <>
      <p className="mb-3 text-sm text-muted">{pc.tableNote}</p>
      <div className="max-h-[70vh] overflow-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label={pc.tableCaption}>
        <table className="w-full border-collapse text-sm" data-testid="raci-table">
          <caption className="sr-only">{pc.tableCaption}</caption>
          <thead className="sticky top-0 z-10 bg-stone">
            <tr>
              <th scope="col" className="sticky left-0 z-20 min-w-[9.5rem] sm:min-w-[13rem] border-b border-line bg-stone px-3 py-2 text-left font-semibold text-ink">{pc.tableCard}</th>
              {web.people.map((p) => (
                <th key={p.name} scope="col" className="min-w-[5.5rem] border-b border-l border-line px-2 py-2 align-bottom font-semibold text-ink">
                  <span className="flex flex-col items-center gap-1 text-center">
                    <Avatar name={p.name} image={imageOf(p.name)} size={28} />
                    <span className="text-xs leading-tight">{p.name}</span>
                    {titleOf(p.name) ? <span className="text-[0.75rem] font-normal leading-tight text-muted">{titleOf(p.name)}</span> : null}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {web.cards.map((c) => (
              <tr key={c.id} className="hover:bg-stone/60">
                <th scope="row" className="sticky left-0 z-[5] border-b border-line bg-raised px-3 py-2 text-left font-normal">
                  <button onClick={() => open(c.id)} title={copy.drawer.open(c.title)} className={`cursor-pointer text-left leading-snug underline-offset-2 hover:underline ${c.sealed ? "text-porphyry" : "text-ink"}`}>
                    {c.sealed ? <><Lock size={12} aria-hidden className="mr-1 inline align-[-1px]" /><span className="sr-only">{copy.people.webSealed}: </span></> : null}{c.title}
                  </button>
                </th>
                {web.people.map((p) => {
                  const r = roleOf(c.id, p.name);
                  return (
                    <td key={p.name} className="border-b border-l border-line px-2 py-2 text-center">
                      {r ? <><Letter role={r} /><span className="sr-only">{copy.people.webRoles[r]}</span></> : <span className="sr-only">{pc.notNamed}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-stone">
              <th scope="row" className="sticky left-0 z-[5] bg-stone px-3 py-2 text-left font-semibold text-ink">{pc.tableTotal}</th>
              {web.people.map((p) => <td key={p.name} className="border-l border-line px-2 py-2 text-center font-semibold tabular-nums text-ink">{p.cards}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
