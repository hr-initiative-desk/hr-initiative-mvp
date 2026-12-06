"use client";

import { HelpTip } from "@/components/shell/HelpTip";
// Document drafting: from one card, the documents that fit it (src/lib/documents/suggest.ts: a policy update memo, an announcement,
// an offer letter, a policy acknowledgment, a one page brief), and a weekly status report from the board.
// The AI (or the built-in reader) only finds values for a fixed template's blanks; every value is checked word for word against
// the card field it cites, and anything the card does not say stays blank and visible. A person fills the rest and approves.
// Nothing is sent from here: the person downloads the .docx or prints it. Rules: src/lib/documents/fill.ts.
// Any surface (the Desk, the palette, an agent step) opens the studio with: window.dispatchEvent(new CustomEvent(DOCUMENTS_EVENT, { detail }))
// where detail is { type: <a card type>, itemId } or { type: "status_report" } or { docId }.
// At Auto (the AI help dial's top level) picking a card drafts its best fit straight away: a draft only, per the heat map's draftDocument.
import { aiHeaders } from "@/lib/ai/modelPrefs";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Check, Download, FileSignature, FilePlus2, FileText, Lock, MessageSquare, Printer, RotateCcw, Stamp, Trash2, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { blanks, fieldsFor, grounded, refusal, sourcesOf, typed, type Fields } from "@/lib/documents/fill";
import { buildReport } from "@/lib/documents/report";
import { fileName, pageCount, plain, render, type RBlock, type Run } from "@/lib/documents/render";
import { pickTopic, topicOf } from "@/lib/documents/topics";
import { EMPTY, parseKept, scrubReport, storeKey, upsert, visible, type DocRecord, type Kept } from "@/lib/documents/store";
import { CARD_TYPES, OFFERED, TEMPLATES, type CardDocType, type DocType } from "@/lib/documents/templates";
import { otherDocs, suggestDocs } from "@/lib/documents/suggest";
import { ACTIONS, band, gate } from "@/lib/agentic/risk";
import { useAgentic } from "@/components/desk/useAgentic";
import { ChevronDown } from "lucide-react";
import type { Item } from "@/lib/data/types";
import { Button, Chip, Panel, RunProgress, fieldClass, selectClass, useRun } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { documents as c } from "@/ui/copy/documents";
import { usageOf } from "@/lib/ai/usage";

export const DOCUMENTS_EVENT = "hrid:documents";
export type OpenDetail = { type: DocType; itemId?: string } | { docId: string };
export const openDocument = (d: OpenDetail) => window.dispatchEvent(new CustomEvent<OpenDetail>(DOCUMENTS_EVENT, { detail: d }));

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const stamp = (at: string) => new Date(at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const newId = () => `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* ---------- The per-desk store in this browser ---------- */
const STORE_EVENT = "hrid:docs-store";
const cache = new Map<string, { raw: string | null; kept: Kept }>();
function readKept(scope: string): Kept {
  let raw: string | null = null;
  try { raw = localStorage.getItem(storeKey(scope)); } catch { /* private mode */ }
  const hit = cache.get(scope);
  if (hit && hit.raw === raw) return hit.kept;
  const kept = parseKept(raw);
  cache.set(scope, { raw, kept });
  return kept;
}
function writeKept(scope: string, f: (k: Kept) => Kept) {
  try { localStorage.setItem(storeKey(scope), JSON.stringify(f(readKept(scope)))); } catch { /* private mode: nothing is kept */ }
  window.dispatchEvent(new Event(STORE_EVENT));
}
function useKept(scope: string): Kept {
  return useSyncExternalStore(
    (cb) => { window.addEventListener(STORE_EVENT, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(STORE_EVENT, cb); window.removeEventListener("storage", cb); }; },
    () => readKept(scope),
    () => EMPTY,
  );
}
/** Documents this viewer may see: status reports, and documents from cards still on their shareable board. */
function useDocs() {
  const desk = useDesk();
  const kept = useKept(desk.aiScope);
  // Readable now: shareable, not sealed, and not flagged by the net. A card that changed since hides its documents and drops out of saved reports.
  const readable = useMemo(() => new Set(desk.shareableItems.filter((i) => i.sealed === false && !refusal(i)).map((i) => i.id)), [desk.shareableItems]);
  const docs = useMemo(() => visible(kept, readable).map((d) => (d.report && desk.loaded ? { ...d, report: scrubReport(d.report, readable) } : d)), [kept, readable, desk.loaded]);
  return { kept, docs };
}

/* ---------- Small pieces ---------- */
const docTitle = (d: DocRecord) => {
  const f = d.fields;
  const who = f.candidate?.value || f.policy?.value || f.process?.value || f.faq?.value || f.list?.value || (d.type === "agreement" ? f.party?.value || f.work?.value : f.work?.value) || f.section?.value || f.headline?.value;
  return who ? `${c.types[d.type]}: ${who}` : c.types[d.type];
};
export function StatusChip({ d }: { d: Pick<DocRecord, "status"> }) {
  return d.status === "approved"
    ? <Chip tone="ok" icon={Check}>{c.status.approved}</Chip>
    : <Chip tone="warn" icon={FileSignature}>{c.status.draft}</Chip>;
}
// Sourced values wear laurel, a person's own words green, a required blank amber, an optional blank grey.
const originTone = (origin: string, required: boolean) => (origin === "you" ? "ok" : origin === "blank" ? (required ? "warn" : "neutral") : "laurel");

/* ---------- The Today panel ---------- */
export default function DocumentsPanel() {
  const desk = useDesk();
  const { docs } = useDocs();
  const { level } = useAgentic();
  const cards = useMemo(() => desk.shareableItems.filter((i) => i.sealed === false && i.status !== "done" && !refusal(i)), [desk.shareableItems]);
  const [cardId, setCardId] = useState("");
  const [type, setType] = useState<CardDocType>("policy");
  const [anyway, setAnyway] = useState(false);
  const pick = cards.find((i) => i.id === cardId);
  const fit = useMemo(() => (pick ? suggestDocs(pick) : []), [pick]);
  const offered: CardDocType[] = anyway ? [...fit, ...otherDocs(fit)] : fit;
  // The type shown is always one on offer for this card, whatever was picked for the last one.
  const eff: CardDocType | null = offered.includes(type) ? type : offered[0] ?? null;
  // At Auto the desk drafts the best fit as soon as a card is picked; below Auto it preselects it for one press.
  const autoDraft = gate(level, band(ACTIONS.draftDocument)) === "auto";
  if (!desk.loaded || !desk.shareableItems.length) return null;
  const drafts = docs.filter((d) => d.status === "draft").length;
  const approved = docs.length - drafts;
  const choose = (id: string) => {
    setCardId(id); setAnyway(false);
    const card = cards.find((i) => i.id === id);
    if (!card) return;
    const best = suggestDocs(card)[0];
    if (!best) return;
    setType(best);
    if (autoDraft) { desk.say({ tone: "ok", text: c.autoDrafting(c.types[best].toLowerCase(), card.title) }); openDocument({ type: best, itemId: card.id }); }
  };
  return (
    <div id="documents" className="scroll-mt-6">
    <Panel title={c.title} icon={FileText} meta={c.meta(drafts, approved)} id="docs" tip={<HelpTip tip="documents" />}>
      <p className="mb-3 max-w-[68ch] text-sm text-muted">{c.intro}</p>
      <div className="mb-4 grid gap-3 rounded-lg border border-line bg-stone p-3.5">
        <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <label className="grid gap-1 text-sm font-medium text-muted">{c.pickCard}
            <select className={selectClass} value={cardId} onChange={(e) => choose(e.target.value)} data-testid="doc-card">
              <option value="">{c.pickCardNone}</option>
              {cards.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium text-muted">{c.pickType}
            <select className={selectClass} value={pick && eff ? eff : ""} onChange={(e) => setType(e.target.value as CardDocType)} data-testid="doc-type" disabled={!pick || !offered.length}>
              {pick && offered.length ? (
                <>
                  {fit.length ? <optgroup label={c.fits}>{fit.map((t) => <option key={t} value={t}>{c.types[t]}</option>)}</optgroup> : null}
                  {anyway ? <optgroup label={c.others}>{otherDocs(fit).map((t) => <option key={t} value={t}>{c.types[t]}</option>)}</optgroup> : null}
                </>
              ) : <option value="">{pick ? c.noFitOption : c.pickCardFirst}</option>}
            </select>
          </label>
        </div>
        {pick && !fit.length ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-line bg-raised px-3 py-2 text-sm text-ink-body" data-testid="doc-nofit">
            <MessageSquare size={15} aria-hidden className="shrink-0 text-muted" />{c.noFit}
            {!anyway ? <button type="button" className="cursor-pointer font-semibold text-laurel-ink underline underline-offset-2" onClick={() => { setAnyway(true); setType(OFFERED[0]); }}>{c.anyway}</button> : null}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-2">
          <Button icon={FilePlus2} disabled={!pick || !offered.length} onClick={() => pick && eff && openDocument({ type: eff, itemId: pick.id })}>{c.start}</Button>
          <Button variant="primary" icon={FileText} onClick={() => openDocument({ type: "status_report" })}>{c.draftReport}</Button>
        </div>
        {autoDraft ? <p className="text-xs font-semibold text-ai-ink" data-testid="doc-auto">{c.autoDraft}</p> : null}
        <p className="text-xs text-muted">{c.typeHint[pick && eff ? eff : "status_report"]}</p>
      </div>
      {docs.length === 0 ? <p className="text-sm text-muted">{c.empty}</p> : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2" aria-label={c.title}>
          {docs.slice(0, 6).map((d, i) => (
            <li key={d.id} style={{ "--i": i } as CSSProperties} className="doc-row min-w-0">
              <button type="button" onClick={() => openDocument({ docId: d.id })} aria-label={c.open(docTitle(d))}
                className="group flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-line bg-raised px-3 py-2.5 text-left transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
                <span aria-hidden className="doc-thumb grid size-10 shrink-0 place-items-center rounded-md border border-line-strong bg-surface text-laurel-ink">
                  {d.status === "approved" ? <Stamp size={18} /> : <FileSignature size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{docTitle(d)}</span>
                  <span className="block truncate text-sm text-muted">{d.cardTitle ? c.forCard(d.cardTitle) : c.fromBoard}{d.status === "draft" && blanks(d.type, d.fields, d.topic).length ? `, ${c.blanksLeft(blanks(d.type, d.fields, d.topic).length)}` : ""}</span>
                </span>
                <span className="shrink-0"><StatusChip d={d} /></span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
    </div>
  );
}

/* ---------- The card drawer section ---------- */
export function DrawerDocuments({ item }: { item: Item }) {
  const { docs } = useDocs();
  const no = refusal(item);
  const mine = docs.filter((d) => d.cardId === item.id);
  return (
    <section aria-labelledby="drawer-docs">
      <h3 id="drawer-docs" className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-muted"><FileText size={16} aria-hidden />{c.drawer.title}</h3>
      {no ? <p className="text-sm text-muted"><Lock size={14} aria-hidden className="mr-1 inline align-[-2px]" />{no === "sealed" ? c.drawer.sealed : c.drawer.sensitive}</p> : (
        <>
          <DrawerDocButtons key={item.id} item={item} />
          {mine.length ? (
            <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1.5">
              {mine.map((d) => (
                <li key={d.id} className="min-w-0">
                  <button type="button" onClick={() => openDocument({ docId: d.id })} className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-line px-2.5 py-1.5 text-left text-sm hover:border-muted hover:bg-stone">
                    <span className="min-w-0 truncate font-semibold text-ink">{docTitle(d)}</span><span className="shrink-0"><StatusChip d={d} /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className="mt-1.5 text-xs text-muted">{c.drawer.none}</p>}
        </>
      )}
    </section>
  );
}

/** Only the documents that fit this card (the best fit as the main button). A card whose work is a message gets none, says so,
 *  and keeps a quiet way to pick one anyway for the rare card the words miss. */
function DrawerDocButtons({ item }: { item: Item }) {
  const [more, setMore] = useState(false);
  const fit = suggestDocs(item);
  return (
    <div className="grid gap-2" data-testid="drawer-doc-fits">
      {!fit.length ? <p className="flex items-start gap-1.5 text-sm text-muted" data-testid="drawer-doc-nofit"><MessageSquare size={14} aria-hidden className="mt-[3px] shrink-0" />{c.drawer.noFit}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        {fit.map((t, i) => (
          <Button key={t} size="sm" variant={i === 0 ? "primary" : "quiet"} icon={FilePlus2} data-doc={t} onClick={() => openDocument({ type: t, itemId: item.id })}>{c.drawer.draft(c.types[t])}</Button>
        ))}
        {!fit.length ? (more ? otherDocs(fit).map((t) => (
          <Button key={t} size="sm" variant="ghost" icon={FilePlus2} data-doc={t} onClick={() => openDocument({ type: t, itemId: item.id })}>{c.drawer.draft(c.types[t])}</Button>
        )) : <Button size="sm" variant="ghost" icon={ChevronDown} aria-expanded={false} onClick={() => setMore(true)}>{c.drawer.more}</Button>) : null}
      </div>
    </div>
  );
}

/* ---------- The paper ---------- */
function Slot({ r, hot, setHot, onPick, approved }: { r: Extract<Run, { field: string }>; hot: string | null; setHot: (k: string | null) => void; onPick: (k: string) => void; approved: boolean }) {
  const on = hot === r.field;
  const cls = r.blank
    ? `doc-blank ${approved ? "" : "cursor-pointer"} rounded-[3px] border border-dashed border-warn bg-warn-soft px-1 font-semibold text-warn ${on ? "ring-2 ring-laurel" : ""}`
    : `doc-fill ${approved ? "" : "cursor-pointer"} rounded-[2px] ${approved ? "" : "bg-laurel-soft/60 underline decoration-laurel decoration-dotted underline-offset-4"} ${on ? "ring-2 ring-laurel" : ""}`;
  const title = r.blank ? c.studio.origin.blank : c.studio.origin[r.from ?? "you"];
  return (
    <span data-slot={r.field} data-blank={r.blank || undefined} title={title} className={`${cls} transition-shadow duration-150`}
      onMouseEnter={() => setHot(r.field)} onMouseLeave={() => setHot(null)} onClick={approved ? undefined : () => onPick(r.field)}>
      {r.blank ? c.studio.blank(r.label) : r.value}
    </span>
  );
}

function Runs({ runs, ...p }: { runs: Run[]; hot: string | null; setHot: (k: string | null) => void; onPick: (k: string) => void; approved: boolean }) {
  return <>{runs.map((r, i) => ("text" in r ? <span key={i} className="whitespace-pre-line">{r.text}</span> : <Slot key={i} r={r} {...p} />))}</>;
}

function Paper({ blocks, approved, approvedAt, ...p }: { blocks: RBlock[]; approved: boolean; approvedAt: string | null; hot: string | null; setHot: (k: string | null) => void; onPick: (k: string) => void }) {
  return (
    <article data-testid="doc-paper" className="doc-paper relative mx-auto w-full max-w-[720px] overflow-hidden rounded-md border border-line bg-white px-[clamp(20px,6vw,64px)] py-[clamp(24px,6vw,56px)] text-[15.5px] leading-relaxed text-[#16181c] shadow-2">
      {!approved ? <span aria-hidden className="doc-watermark pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-[24deg] select-none font-display text-[clamp(64px,14vw,132px)] font-bold tracking-[.2em] text-[#9e2a1e]/[.07]">{c.studio.draftMark}</span> : null}
      <div className="relative grid gap-3.5">
        {blocks.map((b, i) => {
          const st = { "--i": i } as CSSProperties;
          // The approval stamp presses down beside the date line, where the eye already is.
          if (approved && i === blocks.findIndex((x) => x.kind === "meta" || x.kind === "title")) return (
            <div key={`s${i}`} className="contents">
              <div className="relative -mb-3.5 h-0">
                <span data-testid="doc-stamp" className="doc-stamp absolute -top-1 right-0 z-10 rotate-[-8deg] rounded-md border-[3px] border-[#1f5a3a] bg-white/80 px-3 py-1 text-center font-display text-sm font-bold tracking-[.18em] text-[#1f5a3a] uppercase">
                  {c.status.approved}{approvedAt ? <span className="block text-[11px] tracking-normal normal-case">{stamp(approvedAt)}</span> : null}
                </span>
              </div>
              {block(b, i, st)}
            </div>
          );
          return block(b, i, st);
        })}
      </div>
    </article>
  );

  function block(b: RBlock, i: number, st: CSSProperties) {
    const R = (rs: Run[]) => <Runs runs={rs} approved={approved} {...p} />;
    switch (b.kind) {
      case "title": return <h2 key={i} style={st} data-part className="mt-1 text-center font-display text-[clamp(20px,2.8vw,28px)] font-bold leading-tight tracking-[.06em] text-[#1d3b2a] uppercase">{R(b.runs)}</h2>;
      case "subtitle": return <p key={i} style={st} data-part className="-mt-2 border-b border-[#b9975b]/60 pb-3 text-center text-[12.5px] font-semibold tracking-[.22em] text-[#5e450a] uppercase">{R(b.runs)}</p>;
      case "meta": return <p key={i} style={st} data-part className="text-sm text-[#5a5d64]">{R(b.runs)}</p>;
      case "h": return b.num
        ? <h3 key={i} style={st} data-part className="mt-3 flex items-baseline gap-2 font-display text-[17px] font-bold text-[#1d3b2a] [break-after:avoid]"><span className="tabular-nums text-[#8a6a2f]">{b.num}</span>{plain(b.runs)}</h3>
        : <h3 key={i} style={st} data-part className="mt-3 font-display text-sm font-bold tracking-[.12em] text-[#5e450a] uppercase [break-after:avoid]">{plain(b.runs)}</h3>;
      case "legal": return <p key={i} style={st} data-part role="note" className="rounded-md border border-[#7a5106]/50 bg-[#fbefd5] px-3 py-2 text-sm font-semibold text-[#7a5106]">{plain(b.runs)}</p>;
      case "note": return <p key={i} style={st} data-part className="text-[13px] text-[#5a5d64] italic">{plain(b.runs)}</p>;
      case "p": return <p key={i} style={st} data-part>{b.num ? <span className="mr-1.5 font-semibold tabular-nums text-[#8a6a2f]">{b.num}</span> : null}{b.lead ? <strong className="font-semibold text-[#1d3b2a]">{b.lead}. </strong> : null}{R(b.runs)}</p>;
      case "facts": return (
        <table key={i} style={st} data-part className="doc-facts w-full border-collapse border border-[#2a2a2a]/70 text-[14px]">
          <tbody>{b.rows.map((r, j) => (
            <tr key={j} className="border-t border-[#ded1ba] first:border-t-0">
              <th scope="row" className="w-[34%] bg-[#f5f0e8] px-3 py-1.5 text-left text-[11.5px] font-bold tracking-[.06em] text-[#1d3b2a] uppercase">{r.label}</th>
              <td className="px-3 py-1.5">{R(r.runs)}</td>
            </tr>
          ))}</tbody>
        </table>
      );
      case "grid": return (
        <div key={i} style={st} data-part tabIndex={0} role="region" aria-label={c.studio.table} className="overflow-x-auto">
          <table className="w-full border-collapse text-[13.5px]">
            <thead><tr>{b.head.map((h, j) => <th key={j} scope="col" className="border border-[#cbc3b3] bg-[#f5f0e8] px-2 py-1.5 text-left text-[11.5px] font-bold tracking-[.05em] text-[#1d3b2a] uppercase">{h}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, j) => <tr key={j} className="[break-inside:avoid]">{r.map((x, k) => <td key={k} className="border border-[#cbc3b3] px-2 py-1.5 align-top">{R(x)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      case "items": {
        if (b.check) return (
          <ul key={i} style={st} data-part className="grid gap-1.5">
            {b.items.map((x, j) => <li key={j} className="flex items-start gap-2.5"><span aria-hidden className="mt-[5px] size-3.5 shrink-0 rounded-[3px] border-[1.5px] border-[#5e450a]/70" /><span className="sr-only">{c.studio.box} </span><span className="min-w-0">{R(x)}</span></li>)}
          </ul>
        );
        const L = b.ordered ? "ol" : "ul";
        return <L key={i} style={st} data-part className={`${b.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-6 marker:text-[#8a6a2f]`}>{b.items.map((x, j) => <li key={j}>{R(x)}</li>)}</L>;
      }
      case "notice": return (
        <aside key={i} style={st} data-part className="rounded-[4px] border border-[#2a2a2a]/70 bg-[#f5f0e8] px-4 py-3 text-[14px]">
          <p className="mb-1 text-[11.5px] font-bold tracking-[.12em] text-[#1d3b2a] uppercase">{b.title}</p>
          <p>{R(b.runs)}</p>
        </aside>
      );
      case "qa": return (
        <div key={i} style={st} data-part className="[break-inside:avoid]">
          <p className="font-semibold text-[#1d3b2a]">{R(b.q)}</p>
          <p className="mt-0.5">{R(b.a)}</p>
        </div>
      );
      case "break": return (
        <div key={i} data-part data-break role="separator" aria-label={c.studio.newPage} className="doc-break relative my-4 -mx-[clamp(20px,6vw,64px)] border-t-2 border-dashed border-[#d9d1c1]">
          <span data-noprint className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-white px-2 text-[11px] font-semibold tracking-[.12em] text-[#8a8170] uppercase">{c.studio.newPage}</span>
        </div>
      );
      case "rule": return <div key={i} style={st} data-part className="grid gap-6 pt-2">{Array.from({ length: b.count }, (_, j) => <span key={j} aria-hidden className="h-px bg-[#c9c1b1]" />)}</div>;
      case "list": return <ul key={i} style={st} data-part className="list-disc space-y-1 pl-5">{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul>;
      case "table": {
        // One row of counts reads better as tiles on screen (the .docx keeps the table).
        if (b.rows.length === 1) return (
          <dl key={i} style={st} data-part className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {b.head.map((h, j) => (
              <div key={j} className="flex flex-col-reverse rounded-md border border-[#e2dcd0] bg-[#f7f4ee] px-3 py-2">
                <dt className="text-xs text-[#5a5d64]">{h}</dt>
                <dd className="font-display text-2xl font-bold tabular-nums text-[#16181c]">{b.rows[0][j]}</dd>
              </div>
            ))}
          </dl>
        );
        return (
          <div key={i} style={st} data-part tabIndex={0} role="region" aria-label={c.studio.table} className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead><tr>{b.head.map((h, j) => <th key={j} scope="col" className="border border-[#cbc3b3] bg-[#f1e6cc] px-2 py-1.5 text-left font-semibold">{h}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((x, k) => <td key={k} className="border border-[#cbc3b3] px-2 py-1.5 tabular-nums">{x}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      }
      case "sign2": return (
        <div key={i} style={st} data-part className="mt-4 grid gap-8 sm:grid-cols-2 [break-inside:avoid]">
          {b.cols.map((col) => (
            <div key={col.head} className="grid content-start gap-6">
              <p className="text-[11.5px] font-bold tracking-[.12em] text-[#1d3b2a] uppercase">{col.head}</p>
              {col.lines.map((l) => <p key={l} className="flex items-end gap-2 text-sm text-[#5a5d64]"><span className="shrink-0">{l}</span><span aria-hidden className="mb-1 h-px flex-1 bg-[#9c9484]" /></p>)}
            </div>
          ))}
        </div>
      );
      case "sign": return (
        <div key={i} style={st} data-part className="mt-6 grid gap-6 [break-inside:avoid]">
          {b.lines.map((l) => <p key={l} className="flex items-end gap-2 text-sm text-[#5a5d64]"><span className="shrink-0">{l}</span><span aria-hidden className="mb-1 h-px flex-1 bg-[#9c9484]" /></p>)}
        </div>
      );
    }
  }
}

/* ---------- The studio (one per page, opened by event) ---------- */
type Busy = { type: CardDocType; itemId: string } | null;

export function DocumentStudio() {
  const desk = useDesk();
  const scope = desk.aiScope;
  const { kept, docs } = useDocs();
  const ref = useRef<HTMLDialogElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const drafting = useRun(1200);
  const draftApi = drafting.api;
  const [note, setNote] = useState<string | null>(null);
  const [hot, setHot] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [mounted, setMounted] = useState(false);
  const inputs = useRef<Record<string, HTMLInputElement | HTMLTextAreaElement | null>>({});
  const inFlight = useRef(false);
  /** The draft in flight; closing the studio clears it, so a late answer never reopens the studio. */
  const token = useRef(0);
  const doc = docs.find((d) => d.id === openId) ?? null;
  const shown = Boolean(doc || busy || note);

  useEffect(() => { queueMicrotask(() => setMounted(true)); }, []);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (shown && !d.open) d.showModal();
    if (!shown && d.open) d.close();
  }, [shown]);

  const close = useCallback(() => { token.current++; inFlight.current = false; setOpenId(null); setBusy(null); setNote(null); setConfirm(false); draftApi.clear(); }, [draftApi]);
  const save = useCallback((d: DocRecord) => writeKept(scope, (k) => upsert(k, d)), [scope]);
  const canAi = desk.readers.some((r) => r !== "local") && !desk.outage;

  const fill = async (type: CardDocType, item: Item, my: number, keep?: DocRecord) => {
    const t0 = Date.now();
    const today = iso(new Date());
    let fields: Fields | null = null; let by: DocRecord["by"] = "local"; let dropped = 0;
    if (my === token.current) draftApi.step(1, { expectMs: canAi ? 9000 : 800 });
    try {
      const res = await fetch("/api/documents", {
        method: "POST", headers: aiHeaders(),
        body: JSON.stringify({ type, local: desk.outage || undefined, card: { id: item.id, title: item.title, detail: item.detail, owner: item.ownerName, due: item.dueDate, quote: item.sourceQuote, project: item.project ?? null, sealed: false } }),
      });
      const j = await res.json().catch(() => null);
      if (my === token.current) draftApi.step(2, { expectMs: 400 });
      if (res.ok && j?.ok && j.fields && typeof j.fields === "object") {
        fields = parseKept(JSON.stringify({ docs: [{ id: "x", type, fields: j.fields }] })).docs[0]?.fields ?? null;
        // The browser checks every value again against the card it holds, so a value the card does not say never lands on the page.
        if (fields) {
          const src = sourcesOf(item);
          for (const [k, f] of Object.entries(fields)) {
            if (!f.value) continue;
            const ok = f.from && f.from !== "you" ? grounded(type, k, f.value, f.from, src) : null;
            fields[k] = ok ? { value: ok, from: f.from } : { value: "", from: null };
          }
        }
        by = j.by === "claude" || j.by === "openai" ? j.by : "local"; dropped = Number(j.dropped) || 0;
      } else if (j?.code === "sealed" || j?.code === "sensitive") { if (my === token.current) { setNote(c.studio.refused[j.code]); draftApi.clear(); } return; }
      desk.logAi({ kind: "document", ok: Boolean(fields), ms: Date.now() - t0, by: by === "board" ? null : by, fellBack: by === "local" && canAi, found: fields ? Object.values(fields).filter((f) => f.value).length : undefined, usage: usageOf(j) });
    } catch { /* the built-in reader below still fills what it can */ }
    if (my !== token.current) return;
    if (!fields) {
      const { localFill } = await import("@/lib/documents/fill");
      fields = localFill(type, sourcesOf(item)); by = "local";
      setNote(c.studio.failed);
    }
    // The company name a person typed once comes back on every new document, marked as theirs.
    if (kept.company && "company" in fields && !fields.company.value) fields = typed(fields, "company", kept.company);
    // Reading the card again keeps everything the person typed.
    if (keep) for (const [k, f] of Object.entries(keep.fields)) if (f.from === "you" && f.value && k in fields) fields = typed(fields, k, f.value);
    if (keep) writeKept(scope, (k) => ({ ...k, docs: k.docs.filter((x) => x.id !== keep.id) }));
    const rec: DocRecord = { id: newId(), type, cardId: item.id, cardTitle: item.title, fields, status: "draft", createdAt: new Date().toISOString(), approvedAt: null, by, dropped, today, topic: pickTopic(type, item) };
    save(rec);
    setOpenId(rec.id);
    draftApi.done();
  };


  const draftFromCard = async (type: CardDocType, itemId: string, keep?: DocRecord) => {
    if (inFlight.current) return;
    const item = desk.shareableItems.find((i) => i.id === itemId && i.sealed === false);
    if (!item) return;
    const no = refusal(item);
    if (no) { setOpenId(null); setNote(c.studio.refused[no]); return; }
    const my = ++token.current;
    inFlight.current = true; setBusy({ type, itemId }); setNote(null); setOpenId(null);
    draftApi.start(runs.draftDoc.label(TEMPLATES[type].name.toLowerCase()), runs.draftDoc.steps, 500);
    try { await fill(type, item, my, keep); } finally { if (my === token.current) { inFlight.current = false; setBusy(null); } }
  };


  const draftReport = () => {
    const today = iso(new Date());
    // A second press (or a double click) opens today's draft report instead of making another.
    const open = readKept(scope).docs.find((d) => d.type === "status_report" && d.status === "draft" && d.today === today && Date.now() - Date.parse(d.createdAt) < 60_000);
    if (open) { setNote(null); setOpenId(open.id); return; }
    const report = buildReport(desk.shareableItems.filter((i) => i.sealed === false), today);
    let fields: Fields = Object.fromEntries(TEMPLATES.status_report.fields.map((f) => [f.key, { value: "", from: null }]));
    if (desk.personName) fields = typed(fields, "prepared_by", desk.personName);
    if (kept.company) fields = typed(fields, "company", kept.company);
    const rec: DocRecord = { id: newId(), type: "status_report", cardId: null, cardTitle: null, fields, status: "draft", createdAt: new Date().toISOString(), approvedAt: null, by: "board", dropped: 0, today, report };
    save(rec); setNote(null); setOpenId(rec.id);
  };
  // The event listener reads the latest handlers, so it subscribes once.
  const handlers = useRef({ draftFromCard, draftReport });
  useEffect(() => { handlers.current = { draftFromCard, draftReport }; });

  // Opened from anywhere by event.
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<OpenDetail>).detail;
      if (!d) return;
      if ("docId" in d) { setNote(null); setOpenId(d.docId); return; }
      if (d.type === "status_report") handlers.current.draftReport();
      else if (d.itemId && (CARD_TYPES as readonly string[]).includes(d.type)) void handlers.current.draftFromCard(d.type as CardDocType, d.itemId);
    };
    window.addEventListener(DOCUMENTS_EVENT, on);
    return () => window.removeEventListener(DOCUMENTS_EVENT, on);
  }, []);

  const t = doc ? TEMPLATES[doc.type] : busy ? TEMPLATES[busy.type] : null;
  const blocks = useMemo(() => (doc ? render({ type: doc.type, fields: doc.fields, today: doc.today, report: doc.report, topic: doc.topic }) : []), [doc]);
  const pages = useMemo(() => pageCount(blocks), [blocks]);
  const topic = doc ? topicOf(doc.topic) : null;
  const missing = doc ? blanks(doc.type, doc.fields, doc.topic) : [];
  const approved = doc?.status === "approved";

  const edit = (key: string, value: string) => {
    if (!doc || approved) return;
    save({ ...doc, fields: typed(doc.fields, key, value) });
    const def = TEMPLATES[doc.type].fields.find((f) => f.key === key);
    if (def?.remember && value.trim()) writeKept(scope, (k) => ({ ...k, company: value.trim().slice(0, 120) }));
  };
  const pick = (key: string) => { const el = inputs.current[key]; if (el && !approved) { el.focus(); el.scrollIntoView({ block: "nearest", behavior: "smooth" }); } };
  const download = async () => {
    if (!doc) return;
    const { toDocx } = await import("@/lib/documents/docx");
    const blob = await toDocx(blocks, { draft: !approved, title: docTitle(doc), company: doc.fields.company?.value ?? "" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = fileName({ type: doc.type, fields: doc.fields, today: doc.today }, approved);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const remove = () => {
    if (!doc) return;
    if (!confirm) { setConfirm(true); return; }
    writeKept(scope, (k) => ({ ...k, docs: k.docs.filter((d) => d.id !== doc.id) }));
    close();
  };

  if (!mounted) return null;
  return createPortal(
    <dialog ref={ref} aria-labelledby="doc-title" onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }}
      className="docstudio fixed inset-0 m-auto h-[min(94dvh,1100px)] max-h-none w-[min(1240px,96vw)] max-w-none overflow-hidden rounded-xl border border-line bg-surface p-0 text-ink shadow-2 backdrop:bg-[rgb(22_24_28/0.45)]">
      <div className="flex h-full flex-col">
        <header data-noprint className="flex flex-wrap items-center gap-2 border-b border-line bg-raised px-4 py-2.5 sm:px-5">
          <FileText size={20} aria-hidden className="text-laurel-ink" />
          <h2 id="doc-title" className="mr-1 font-display text-lg font-bold">{t ? (doc ? docTitle(doc) : c.types[t.type]) : c.title}</h2>
          {doc ? <StatusChip d={doc} /> : null}
          {doc ? <Chip tone="neutral" icon={FileText}><span data-testid="doc-pages">{c.studio.pages(pages)}</span></Chip> : null}
          <span className="flex-1" />
          {doc ? (
            <>
              {approved
                ? <Button size="sm" icon={RotateCcw} onClick={() => save({ ...doc, status: "draft", approvedAt: null })}>{c.studio.reopen}</Button>
                : <Button size="sm" variant="primary" icon={Stamp} disabled={missing.length > 0} aria-describedby="doc-approve-note" onClick={() => save({ ...doc, status: "approved", approvedAt: new Date().toISOString() })}>{c.studio.approve}</Button>}
              <Button size="sm" icon={Download} aria-label={c.studio.docx} onClick={() => { void download(); }}><span className="hidden sm:inline">{c.studio.docx}</span></Button>
              <Button size="sm" icon={Printer} aria-label={c.studio.print} onClick={() => window.print()}><span className="hidden sm:inline">{c.studio.print}</span></Button>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={remove} aria-label={confirm ? c.studio.removeConfirm : c.studio.remove}>{confirm ? c.studio.removeConfirm : null}</Button>
            </>
          ) : null}
          <Button variant="icon" size="sm" icon={X} aria-label={c.studio.close} onClick={close} />
        </header>
        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto md:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] md:overflow-hidden">
          <aside data-noprint aria-label={c.studio.fields} className="border-b border-line bg-raised p-4 md:min-h-0 md:overflow-y-auto md:border-r md:border-b-0 sm:p-5">
            {busy && !doc ? (
              <div className="grid gap-3">
                {drafting.run ? <RunProgress testId="doc-run" run={drafting.run} onCancel={close} /> : <p className="font-semibold">{c.studio.writing}</p>}
                {TEMPLATES[busy.type].fields.map((f, i) => <div key={f.key} style={{ "--i": i } as CSSProperties} className="doc-skel h-14 rounded-lg bg-stone" />)}
              </div>
            ) : doc ? (
              <div className="grid gap-3">
                <p className="text-sm text-muted">{c.studio.fieldsNote}</p>
                {doc.by !== "board" ? <p className="text-xs font-semibold text-laurel-ink">{c.studio.by[doc.by]}</p> : null}
                {doc.type !== "status_report" ? <p className="rounded-md border border-line bg-stone px-2.5 py-1.5 text-xs text-ink-body" data-testid="doc-topic">{topic && topic.docs.includes(doc.type) ? c.studio.topic(topic.name) : c.studio.generic}</p> : null}
                {doc.dropped ? <p className="rounded-md border border-line bg-stone px-2.5 py-1.5 text-xs text-ink-body">{c.studio.dropped(doc.dropped)}</p> : null}
                {note ? <p className="rounded-md border border-porphyry-line bg-porphyry-soft px-2.5 py-1.5 text-xs text-ink">{note}</p> : null}
                {fieldsFor(doc.type, doc.topic).map((f, i) => {
                  const v = doc.fields[f.key] ?? { value: "", from: null };
                  const origin = v.value ? (v.from ?? "you") : "blank";
                  const id = `docf-${f.key}`;
                  const Input = f.kind === "long" ? "textarea" : "input";
                  return (
                    <div key={f.key} style={{ "--i": i } as CSSProperties} data-field={f.key}
                      className={`doc-field grid gap-1 rounded-lg border p-2.5 transition-colors duration-150 ${hot === f.key ? "border-laurel bg-laurel-soft/40" : "border-transparent"}`}
                      onMouseEnter={() => setHot(f.key)} onMouseLeave={() => setHot(null)}>
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <label htmlFor={id} className="text-sm font-semibold text-ink">{f.label}{f.required ? <span className="text-danger" aria-hidden> *</span> : null}{f.required ? <span className="sr-only"> {c.studio.required}</span> : null}</label>
                        <Chip tone={originTone(origin, f.required)}>{c.studio.origin[origin]}</Chip>
                      </div>
                      <Input id={id} ref={(el: HTMLInputElement | HTMLTextAreaElement | null) => { inputs.current[f.key] = el; }}
                        value={v.value} disabled={approved} rows={f.kind === "long" ? 4 : undefined}
                        onFocus={() => setHot(f.key)} onBlur={() => setHot(null)}
                        onChange={(e) => edit(f.key, e.target.value)}
                        className={`${fieldClass} ${f.kind === "long" ? "py-2" : ""} ${!v.value ? "border-dashed border-warn" : ""}`} />
                      {f.hint ? <p className="text-xs text-muted">{f.hint}</p> : !f.from.length ? <p className="text-xs text-muted">{c.studio.typedOnly}</p> : null}
                    </div>
                  );
                })}
                <p id="doc-approve-note" className={`text-sm ${approved ? "text-ok" : missing.length ? "text-warn" : "text-muted"}`}>
                  {approved ? c.studio.approvedOn(stamp(doc.approvedAt ?? doc.createdAt)) : missing.length ? c.studio.approveBlocked(missing.length) : c.statusHint.draft}
                </p>
                <p className="text-xs text-muted">{c.studio.sentNote}</p>
                {doc.cardId ? (
                  <Button size="sm" variant="ghost" icon={RotateCcw} disabled={approved} onClick={() => { void draftFromCard(doc.type as CardDocType, doc.cardId!, doc); }}>{c.studio.refill}</Button>
                ) : null}
              </div>
            ) : note ? <p role="alert" className="rounded-md border border-porphyry-line bg-porphyry-soft px-3 py-2 text-sm text-ink">{note}</p> : null}
          </aside>
          <div className="doc-desk bg-stone p-3 sm:p-6 md:min-h-0 md:overflow-y-auto" tabIndex={0} role="region" aria-label={c.studio.preview}>
            {doc ? <Paper key={`${doc.id}-${doc.status}`} blocks={blocks} approved={approved} approvedAt={doc.approvedAt} hot={hot} setHot={setHot} onPick={pick} /> : busy ? (
              <div aria-hidden className="doc-paper mx-auto grid w-full max-w-[720px] gap-4 rounded-md border border-line bg-white px-[clamp(20px,6vw,64px)] py-14 shadow-2">
                {[40, 70, 95, 88, 92, 60, 80].map((w, i) => <div key={i} style={{ width: `${w}%`, "--i": i } as CSSProperties} className="doc-skel h-4 rounded bg-[#efe9dd]" />)}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
