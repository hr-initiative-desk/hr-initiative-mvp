"use client";

// One proposal waiting for a person's yes. Blanks stay blank and are flagged; the person can fill them before approving.
import { useState } from "react";
import { Check, CheckCheck, Clock, Lock, Pencil, Sparkles, Undo2, Unlock, User, X } from "lucide-react";
import { copy } from "@/ui/copy";
import type { StoredProposal } from "@/lib/data/types";
import { AreaSelect, Button, Chip, Field, FunctionChip, Quote, fieldClass } from "@/ui/kit";
import { shortDate } from "@/ui/format";
import type { Edits } from "./DeskProvider";
import { topicOnly } from "@/lib/sensitivity/topicOnly";
import { suggestOwner } from "@/lib/people/suggest";
import { routeTeam, teamOf } from "@/lib/people/teams";
import type { Profile } from "@/lib/people/profiles";
import { areaName } from "@/ui/kit";
import { profiles as pc } from "@/ui/copy/profiles";
import { resolveName } from "@/lib/extraction/people";
import { localToday, quickDates } from "@/lib/extraction/quickDates";
import type { Goal } from "@/lib/data/types";
import { deadlines as dl } from "@/ui/copy/deadlines";
import { agentic as ac } from "@/ui/copy/agentic";
import { handoff as hc } from "@/ui/copy/handoff";
import type { Fill } from "@/lib/agentic/level";
import type { Band } from "@/lib/agentic/risk";

/** What a person has set by hand on owner or date. undefined = nothing yet, so the notes (or an AI fill) show. "" = left blank on purpose. */
export type Picks = { owner?: string; due?: string; title?: string; area?: string };

export { topicOnly };

export type { Edits };

const TOPIC: Record<string, string> = { individual_employee: "One person", pay: "Pay", discipline: "Discipline", medical: "Medical", leave: "Leave", investigation: "Investigation", performance: "Performance" };

// On a phone the list becomes a stack: only the current proposal shows, and the stack bar on Intake steps through the rest.
const STACK = { none: "", hidden: "max-sm:hidden", current: "max-sm:!border-t-0 max-sm:!pt-1 max-sm:motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]", boxed: "max-sm:motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]" } as const;
// boxed: a New card keeps its full hairline on the phone stack (a card with a top edge missing reads as a one-sided bar).

/** Desk people whose name the quote uses ("Ricky has the deck" offers Ricky Garrard), at most three. Never a tool or team. */
export function namedInQuote(quote: string, people: readonly string[]): string[] {
  const out: string[] = [];
  for (const m of quote.matchAll(/(?<![\p{L}\p{N}])\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?/gu)) {
    const hit = resolveName(m[0], people, { shortForms: false }) ?? resolveName(m[0].split(" ")[0], people, { shortForms: false });
    if (hit && !out.includes(hit)) out.push(hit);
  }
  return out.slice(0, 3);
}

export default function ProposalCard({ p, n, busy, onApprove, onReject, onApproveShared, areas = [], stack, profiles = [], fill = {}, picks = {}, onPick, ready = false, risk, riskAuto, fresh = false, people = [], goal = null }: {
  p: StoredProposal; n?: number; stack?: "current" | "hidden"; busy: boolean; onApprove: (edits?: Edits) => void; onReject: () => void; onApproveShared?: (edits?: Edits) => void; areas?: readonly string[];
  /** R19 people profiles: when the notes name no owner, the card suggests one from these (a person still has to use it and approve). */
  profiles?: readonly Profile[];
  /** Signed-in members' names: with the profiles, the people a blank owner can be picked from. */
  people?: readonly string[];
  /** The goal date of this proposal's project, if an owner set one: offered as one more quick pick, with its reason. */
  goal?: Goal | null;
  /** The agentic dial's fills for this card (src/lib/agentic/level.ts). Empty at "Suggest", and always for sealed or personal cards. */
  fill?: Fill;
  /** Owner and date a person set by hand; kept by Intake so "Approve" buttons above the list approve what each card shows. */
  picks?: Picks;
  onPick?: (field: keyof Picks, value: string) => void;
  /** Lined up at the "Line up" level: complete, safe, nothing flagged. Still waits for a person's yes. */
  ready?: boolean;
  /** The heat map band of approving this card now, and at Auto (src/lib/agentic/risk.ts). The Sprig walk reads them. */
  risk?: Band;
  riskAuto?: Band;
  /** Arrived just now (any source): a sage surface inside a full hairline and a post-it "New" tag, until the person leaves Intake or decides. */
  fresh?: boolean;
}) {
  const d = p.data;
  const sealed = d.sensitivity.level === "sealed";
  // Owner and date: a person's pick wins, then what the notes said, then the AI fill. Derived, so turning the dial down
  // takes an untouched fill away at once, and an Undo (a pick of "") keeps it away.
  const [localPicks, setLocalPicks] = useState<Picks>({});
  const pk = onPick ? picks : localPicks;
  const pick = (field: keyof Picks, value: string) => (onPick ? onPick(field, value) : setLocalPicks((x) => ({ ...x, [field]: value })));
  const title = pk.title ?? d.title;
  const area = pk.area ?? (d.hr_function as string);
  const setTitle = (v: string) => pick("title", v);
  const setArea = (v: string) => pick("area", v);
  // The AI box stays while its field is filled, even after a person changes it (so a select or date input never closes
  // under the keyboard); it goes when Undo leaves the field blank.
  const aiOwner = !d.owner.name && fill.owner && pk.owner !== "" ? fill.owner : null;
  const aiDue = !d.due.date && fill.due && pk.due !== "" ? fill.due : null;
  const ownerMine = aiOwner && pk.owner !== undefined && pk.owner !== aiOwner.name;
  const dueMine = aiDue && pk.due !== undefined && pk.due !== aiDue.date;
  const owner = pk.owner ?? d.owner.name ?? aiOwner?.name ?? "";
  const due = pk.due ?? d.due.date ?? aiDue?.date ?? "";
  const setOwner = (v: string) => pick("owner", v);
  const setDue = (v: string) => pick("due", v);
  const names = [...new Set([...profiles.map((x) => x.name), ...people, owner].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const [editing, setEditing] = useState(false);
  const [used, setUsed] = useState(false);
  // After an Undo of an AI-filled owner the card stays ownerless: no suggestion box pops back up in its place.
  const hint = owner.trim() || (pk.owner === "" && fill.owner) ? null : suggestOwner({ title: title.trim() || d.title, detail: d.detail, sourceQuote: d.source_quote, hrFunction: area, ownerName: owner }, profiles);
  // The notes gave the card to a team: it stays with the team until a person is picked. The route is a suggestion only.
  const team = teamOf(owner);
  const route = team ? routeTeam(team, profiles) : null;
  const named = owner.trim() || hint?.kind === "pick" ? [] : namedInQuote(d.source_quote, [...people, ...profiles.map((x) => x.name)]);
  const today = localToday();
  const dueQuick = due ? [] : quickDates(today);
  const goalPick = !due && goal && goal.date >= today ? goal : null;
  const why = hint?.kind === "pick"
    ? hint.because === "area" ? pc.because.area(areaName(hint.area!)) : hint.because === "area_title" ? pc.because.area_title(areaName(hint.area!), hint.word!) : pc.because.title(hint.word!)
    : null;

  const edits = (): Edits | undefined => {
    const e: Edits = {};
    if (title.trim() && title.trim() !== d.title) e.title = title.trim();
    if ((owner.trim() || null) !== d.owner.name) e.ownerName = owner.trim() || null;
    if ((due || null) !== d.due.date) e.dueDate = due || null;
    if (area !== d.hr_function) e.hrFunction = area;
    return Object.keys(e).length ? e : undefined;
  };
  const r = d.rasci;
  const roles = ([
    [copy.rasci.r, r.responsible ?? ""], [copy.rasci.a, r.approve ?? ""],
    [copy.rasci.s, r.support.join(", ")], [copy.rasci.c, r.consult.join(", ")], [copy.rasci.i, r.inform.join(", ")],
  ] as [string, string][]).filter(([, v]) => v);
  const id = `p-${p.id}`;
  // Re-checked against the edited title and owner, so an edit that names someone takes the one-click share away.
  const shareable = topicOnly(d, { title: title.trim() || d.title, ownerName: owner.trim() || null }) && !!onApproveShared;
  const topics = d.sensitivity.categories.map((c) => TOPIC[c] ?? c).join(", ");

  return (
    <li data-testid="proposal" data-guide="proposal" data-proposal={p.id} data-risk={risk} data-risk-auto={riskAuto} data-land={p.id} data-land-name={d.title} data-fresh={fresh ? "" : undefined} className={`grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-1 ${sealed ? "my-2 rounded-xl border border-porphyry-line bg-porphyry-soft p-4" : fresh ? "my-2 rounded-xl border border-ok/45 bg-ok-soft p-4 first:mt-0" : "border-line py-4 [&+li]:border-t first:pt-1"} ${fresh && stack === "current" ? STACK.boxed : STACK[stack ?? "none"]}`}>
      <span aria-hidden className="font-display text-lg font-bold leading-snug text-laurel">{n ?? ""}</span>
      <div className="flex min-w-0 flex-col gap-2.5">
        {editing ? (
          <Field label={copy.desk.titleLabel}><input value={title} maxLength={90} onChange={(e) => setTitle(e.target.value)} className={fieldClass} /></Field>
        ) : <h3 className="text-[1.0625rem] font-bold leading-snug text-ink">{title}</h3>}
        <div className="flex flex-wrap gap-1.5">
          {fresh ? <span data-chip data-testid="new-tag" title={hc.newTagHint} className="desk-pop inline-flex -rotate-2 items-center rounded-[2px] border border-warn/50 bg-warn-soft px-1.5 py-0.5 text-xs font-bold text-warn shadow-1">{hc.newTag}<span className="sr-only">: {hc.newTagHint}</span></span> : null}
          <FunctionChip fn={area} />
          {sealed ? <Chip tone="seal" icon={Lock}>{topics ? copy.desk.sealedTopics(topics) : copy.desk.sealedBadge}</Chip> : null}
          {aiOwner ? null : owner ? <Chip icon={User}>{owner}</Chip> : <Chip icon={User} className="border border-dashed border-line-strong">{copy.desk.ownerBlank}</Chip>}
          {aiDue ? null : due ? <Chip icon={Clock}>{copy.desk.dueOn(shortDate(due) ?? due)}</Chip> : <Chip icon={Clock} className="border border-dashed border-line-strong">{d.due.raw ? copy.desk.dueBlankSaid(d.due.raw) : copy.desk.dueBlank}</Chip>}
          {ready ? <span data-chip data-testid="ready" title={ac.readyHint} className="inline-flex items-center gap-1 rounded-[2px] border border-ai-mark bg-ai px-1.5 py-0.5 text-xs font-semibold text-ai-ink"><CheckCheck size={13} aria-hidden />{ac.ready}</span> : null}
        </div>
        {aiOwner || aiDue ? (
          <div data-testid="ai-filled" className="grid gap-2 rounded-lg border border-ai-mark/60 bg-ai px-3 py-2.5 text-sm text-ai-ink motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]">
            <p className="flex items-center gap-1.5 font-semibold"><Sparkles size={15} aria-hidden />{ac.filled}<span className="font-normal">{ac.kept}</span></p>
            {aiOwner ? (
              <div data-ai="owner" className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex items-center gap-1 font-semibold"><User size={14} aria-hidden />{ac.owner}</span>
                <select aria-label={ac.changeOwner} value={owner} disabled={busy} onChange={(e) => setOwner(e.target.value)} className="min-h-9 max-w-[14rem] cursor-pointer rounded-lg border border-ai-mark bg-raised px-2 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-stone disabled:cursor-default disabled:opacity-45">
                  {names.map((x) => <option key={x} value={x}>{x}</option>)}
                  <option value="">{ac.noOwner}</option>
                </select>
                <span className="min-w-0">{ownerMine ? ac.changed(aiOwner.name) : ac.ownerWhy(aiOwner.why, areaName(aiOwner.why.kind === "title" ? area : aiOwner.why.area))}</span>
                <Button size="sm" variant="ghost" icon={Undo2} disabled={busy} aria-label={ac.undoOwner(aiOwner.name)} className="ml-auto text-ai-ink" onClick={() => setOwner("")}>{ac.undo}</Button>
              </div>
            ) : null}
            {aiDue ? (
              <div data-ai="due" className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                <span className="inline-flex items-center gap-1 font-semibold"><Clock size={14} aria-hidden />{ac.due}</span>
                <input type="date" aria-label={ac.changeDue} value={due} disabled={busy} onChange={(e) => setDue(e.target.value)} className="min-h-9 cursor-pointer rounded-lg border border-ai-mark bg-raised px-2 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-stone disabled:cursor-default disabled:opacity-45" />
                <span className="min-w-0">{dueMine ? ac.changed(shortDate(aiDue.date) ?? aiDue.date) : ac.dueWhy(aiDue.why, aiDue.days)}</span>
                <Button size="sm" variant="ghost" icon={Undo2} disabled={busy} aria-label={ac.undoDue} className="ml-auto text-ai-ink" onClick={() => setDue("")}>{ac.undo}</Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {dueQuick.length || goalPick ? (
          <div role="group" aria-label={copy.desk.dueQuick} data-testid="due-picks" className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm text-muted">{copy.desk.dueQuick}:</span>
            {goalPick ? (
              <button type="button" disabled={busy} data-testid="due-pick-goal" onClick={() => setDue(goalPick.date)} title={dl.goalPickTitle(goalPick.project, shortDate(goalPick.date) ?? goalPick.date)}
                className="inline-flex min-h-8 cursor-pointer items-center rounded-[2px] border border-laurel bg-laurel-soft px-2.5 text-[0.8125rem] font-semibold text-laurel-ink transition-colors duration-150 hover:bg-stone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel active:bg-stone-2 disabled:pointer-events-none disabled:opacity-45">
                {dl.goalPickLabel}<span className="ml-1 font-normal">{shortDate(goalPick.date)}</span>
              </button>
            ) : null}
            {dueQuick.map((q) => (
              <button key={q.key} type="button" disabled={busy} onClick={() => setDue(q.date)} title={shortDate(q.date) ?? q.date}
                className="inline-flex min-h-8 cursor-pointer items-center rounded-[2px] border border-line-strong bg-raised px-2.5 text-[0.8125rem] font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel active:bg-stone-2 disabled:pointer-events-none disabled:opacity-45">
                {copy.desk.dueQuickLabel[q.key]}<span className="ml-1 font-normal text-muted">{shortDate(q.date)}</span>
              </button>
            ))}
          </div>
        ) : null}
        <p className="text-sm text-muted empty:hidden" aria-live="polite">{!aiDue && due && due !== (d.due.date ?? "") ? copy.desk.dueQuickSet(shortDate(due) ?? due) : ""}</p>
        {!aiDue && due && due !== (d.due.date ?? "") && !editing ? <div><Button size="sm" variant="ghost" icon={X} disabled={busy} onClick={() => setDue(d.due.date ?? "")}>{copy.desk.dueClear}</Button></div> : null}
        {named.length ? (
          <div data-testid="owner-named" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-ink-body" title={copy.desk.ownerNamedRule}>
            <span className="text-muted">{copy.desk.ownerNamed}:</span>
            {named.map((name) => <Button key={name} size="sm" icon={User} disabled={busy} onClick={() => { setOwner(name); setUsed(true); }}>{pc.use(name)}</Button>)}
          </div>
        ) : null}
        {route ? (
          <div data-testid="team-route" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-ink-body" title={pc.teamOwner.rule}>
            <Sparkles size={15} aria-hidden className="shrink-0 text-laurel-ink" />
            <span className="min-w-0">{pc.teamOwner.owns(route.team)} {route.kind === "lead" ? pc.teamOwner.lead(route.team, route.name) : route.kind === "member" ? pc.teamOwner.member(route.team, route.name) : route.kind === "any" ? pc.teamOwner.any(route.team, route.names) : pc.teamOwner.none(route.team)}</span>
            {route.kind === "lead" || route.kind === "member" ? <Button size="sm" icon={User} disabled={busy} className="ml-auto" onClick={() => { setOwner(route.name); setUsed(true); }}>{pc.use(route.name)}</Button> : null}
            {route.kind === "any" ? route.names.map((n) => <Button key={n} size="sm" icon={User} disabled={busy} onClick={() => { setOwner(n); setUsed(true); }}>{pc.use(n)}</Button>) : null}
          </div>
        ) : null}
        {hint?.kind === "pick" ? (
          <div data-testid="owner-suggestion" className="flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-ink-body motion-safe:animate-[land_.28s_cubic-bezier(.2,.8,.2,1)]" title={pc.suggestRule}>
            <Sparkles size={15} aria-hidden className="shrink-0 text-laurel-ink" />
            <span>{pc.suggested}: <b className="text-ink">{hint.name}</b> <span className="text-muted">({why})</span></span>
            <Button size="sm" icon={User} disabled={busy} className="ml-auto" onClick={() => { setOwner(hint.name); setUsed(true); }}>{pc.use(hint.name)}</Button>
          </div>
        ) : hint?.kind === "tie" ? (
          <p className="flex items-center gap-2 text-sm text-muted" title={pc.suggestRule}><Sparkles size={15} aria-hidden className="shrink-0" />{pc.tie(hint.names)}</p>
        ) : null}
        {used && hint === null && owner ? <p className="text-sm text-muted">{pc.usedNote}</p> : null}
        {sealed ? <p className="text-sm text-porphyry">{d.flags.includes("review_meeting") ? copy.desk.reviewReason : d.flags.includes("sealed_by_net") ? copy.desk.netReason : d.sensitivity.reason}</p> : null}
        {shareable ? <p className="text-sm text-ink-body">{copy.desk.topicOnly}</p> : null}
        {editing ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label={copy.areas.label}><AreaSelect id={`${id}-area`} value={area} custom={areas} onChange={setArea} /></Field>
            <Field label={copy.desk.owner}><input id={`${id}-owner`} value={owner} maxLength={80} placeholder={copy.desk.noOwner} onChange={(e) => { setOwner(e.target.value); setUsed(false); }} className={fieldClass} /></Field>
            <Field label={copy.desk.due} hint={!d.due.date && d.due.raw ? copy.desk.dueSaid(d.due.raw) : undefined}><input id={`${id}-due`} type="date" value={due} onChange={(e) => setDue(e.target.value)} className={fieldClass} /></Field>
          </div>
        ) : null}
        <Quote>{d.source_quote}</Quote>
        {roles.length ? (
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-ink-body" title={r.basis === "stated" ? copy.rasci.stated : copy.rasci.suggested}>
            <span className="sr-only">{r.basis === "stated" ? copy.rasci.stated : copy.rasci.suggested}: </span>
            {roles.map(([k, v]) => <span key={k}><b className="mr-1 text-ink">{k}</b>{v}</span>)}
            {r.basis !== "stated" ? <span className="text-muted">({copy.rasci.suggestedShort})</span> : null}
          </p>
        ) : null}
        {d.flags.filter((f) => f !== "sealed_by_net" && f !== "review_meeting").length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label={copy.desk.checks}>
            {d.flags.filter((f) => f !== "sealed_by_net" && f !== "review_meeting").map((f) => <li key={f}><Chip>{copy.flags[f]}</Chip></li>)}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button data-guide="approve" variant="primary" icon={Check} disabled={busy} onClick={() => onApprove(edits())}>{copy.desk.approve}</Button>
          {shareable ? <Button icon={Unlock} disabled={busy} onClick={() => onApproveShared!(edits())}>{copy.desk.approveShared}</Button> : null}
          <Button icon={X} disabled={busy} onClick={onReject}>{copy.desk.reject}</Button>
          <Button icon={Pencil} disabled={busy} aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? copy.desk.doneEditing : copy.desk.edit}</Button>
        </div>
      </div>
    </li>
  );
}
