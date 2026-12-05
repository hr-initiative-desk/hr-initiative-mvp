"use client";

// The Monday brief as a broadsheet: masthead, lead story, more stories in columns, short briefs, a by-the-numbers strip
// and a pull quote. Every word comes from buildEdition, which reads the shareable list only and drops anything sealed.
// A native <dialog> portalled to <body> gives focus trapping and Escape, and lets the print sheet show the paper alone.
import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Quote as QuoteIcon, X } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import type { Edition, Kicker, Story } from "@/lib/brief/edition";
import { featured } from "@/lib/brief/edition";
import type { BriefLine } from "@/lib/brief/brief";
import { shortDate } from "@/ui/format";
import { areaName, Button, Chip, CountUp, FunctionChip, type ChipTone } from "@/ui/kit";
import { copy } from "@/ui/copy";

const p = copy.brief.paper;
export const TONE: Record<Kicker, ChipTone> = { overdue: "danger", dueThisWeek: "warn", inProgress: "laurel", noOwner: "warn", open: "neutral", done: "ok" };

/** One plain sentence of facts from the card: due, owner, area, project. Nothing invented. */
export function storyFacts(s: Story): string {
  const rel = s.days === null ? "" : s.days < 0 ? p.late(-s.days) : p.dueIn(s.days);
  return [
    s.due ? p.dueOn(shortDate(s.due)!, rel) : null,
    s.owner ? p.owner(s.owner) : p.noOwnerYet,
    p.inArea(areaName(s.area)),
    s.project ? p.inProject(s.project) : null,
  ].filter(Boolean).join(" ");
}

function Rule({ children, id }: { children: ReactNode; id: string }) {
  return (
    <h3 id={id} className="mb-4 flex items-center gap-3 font-display text-sm font-bold tracking-[.14em] text-ink uppercase">
      <span className="shrink-0">{children}</span>
      <span aria-hidden className="h-px flex-1 bg-line-strong" />
    </h3>
  );
}

function Headline({ s, className }: { s: Story; className: string }) {
  const desk = useDesk();
  return (
    <button type="button" onClick={() => desk.openItem(s.id)} title={p.openCard(s.title)}
      className={`cursor-pointer text-left font-display font-bold text-ink transition-colors duration-150 hover:text-laurel-ink ${className}`}>
      {s.title}
    </button>
  );
}

function Line({ l }: { l: BriefLine }) {
  const desk = useDesk();
  return (
    <li className="break-inside-avoid py-1.5 text-[15px] leading-snug">
      <button type="button" onClick={() => desk.openItem(l.id)} className="cursor-pointer text-left font-semibold text-ink hover:text-laurel-ink">{l.title.replace(/[.\s]+$/, "")}</button>
      <span className="text-muted">{l.owner ? `, ${l.owner}` : ""}{l.due ? `, ${shortDate(l.due)}` : ""}</span>
    </li>
  );
}

export default function Broadsheet({ open, onClose, edition, dateLabel, actions }: {
  open: boolean; onClose: () => void; edition: Edition; dateLabel: string; actions: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  if (typeof document === "undefined") return null;
  const { lead, stories, pull, numbers, areas, brief } = edition;
  const shown = featured(edition);
  // Each card appears once on the page: overdue first, then the nearest work, then the rest.
  const placed = new Set(shown);
  const rest = (ls: BriefLine[]) => { const out = ls.filter((l) => !placed.has(l.id)).slice(0, 6); out.forEach((l) => placed.add(l.id)); return out; };
  const briefs: [string, BriefLine[]][] = ([
    [copy.brief.overdue, rest(brief.overdue)], [copy.brief.dueThisWeek, rest(brief.dueThisWeek)], [copy.brief.noOwner, rest(brief.noOwner)],
    [copy.brief.inProgress, rest(brief.inProgress)], [copy.brief.done, rest(brief.done)],
  ] as [string, BriefLine[]][]).filter(([, l]) => l.length);
  let part = 0;
  const step = () => ({ "data-paper-part": "", style: { ["--i" as string]: part++ } });

  return createPortal(
    <dialog ref={ref} aria-labelledby="paper-title" onClose={onClose}
      className="broadsheet fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto bg-surface p-0 text-ink backdrop:bg-[rgb(22_24_28/0.45)]">
      {open ? (
        <article className="paper mx-auto min-h-full w-full max-w-[1200px] border-x border-line bg-raised px-5 pt-3 pb-10 shadow-2 sm:px-10 2xl:max-w-[1320px]">
          <div data-noprint className="sticky top-0 z-10 -mx-5 mb-4 flex flex-wrap items-center gap-2 border-b border-line bg-raised/95 px-5 py-2.5 sm:-mx-10 sm:px-10">
            {actions}
            <Button size="sm" icon={X} className="ml-auto" onClick={onClose}>{p.close}</Button>
          </div>

          <header {...step()} className="text-center">
            <div aria-hidden className="h-[3px] border-y border-ink" />
            <h2 id="paper-title" className="py-3 font-display text-[clamp(2.4rem,8vw,5.5rem)] leading-none font-bold tracking-[.02em] text-ink sm:py-5">{p.masthead}</h2>
            <div aria-hidden className="h-px bg-ink" />
            <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 py-2 text-[13px] font-semibold tracking-[.08em] text-muted uppercase">
              <span>{p.desk}</span><span aria-hidden>&middot;</span><span>{p.edition(dateLabel)}</span><span aria-hidden className="hidden sm:inline">&middot;</span><span className="normal-case tracking-normal">{p.built(edition.total)}</span>
            </p>
            <div aria-hidden className="h-[3px] border-y border-ink" />
          </header>

          <section {...step()} aria-labelledby="paper-numbers" className="mt-7">
            <Rule id="paper-numbers">{p.numbers}</Rule>
            <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-6">
              {numbers.map((n) => (
                <div key={n.key} className="flex flex-col-reverse items-center bg-raised px-2 py-4 text-center">
                  <dt className="text-[13px] font-semibold text-muted">{p.stat[n.key]}</dt>
                  <dd className={`font-display text-[clamp(2rem,4vw,2.75rem)] leading-none font-bold tabular-nums ${n.key === "overdue" && n.value > 0 ? "text-danger" : "text-ink"}`}><CountUp value={n.value} from={0} /></dd>
                </div>
              ))}
            </dl>
          </section>

          <div className="mt-9 grid gap-9 lg:grid-cols-[minmax(0,2fr)_1px_minmax(0,1fr)]">
            <section {...step()} aria-labelledby="paper-lead">
              <Rule id="paper-lead">{p.lead}</Rule>
              {lead ? (
                <>
                  <h4><Headline s={lead} className="text-[clamp(1.9rem,4.2vw,3.25rem)] leading-[1.08]" /></h4>
                  <div className="mt-3 flex flex-wrap gap-1.5"><Chip tone={TONE[lead.kicker]}>{p.kicker[lead.kicker]}</Chip><FunctionChip fn={lead.area} /></div>
                  <p className="mt-4 text-lg leading-relaxed text-ink-body">{storyFacts(lead)}</p>
                  <figure className="mt-6">
                    <QuoteIcon size={32} aria-hidden className="text-laurel" />
                    <blockquote className="mt-2 text-[clamp(1.2rem,2.2vw,1.5rem)] leading-snug text-ink italic">
                      <span className="sr-only">{copy.desk.quote}: </span>{lead.quote || p.noQuote}
                    </blockquote>
                    <figcaption className="mt-2 text-sm text-muted">{p.fromNotes}</figcaption>
                  </figure>
                </>
              ) : <p className="text-ink-body">{copy.brief.empty}</p>}
            </section>
            <div aria-hidden className="hidden bg-line lg:block" />
            <aside {...step()} aria-labelledby="paper-briefs" className="min-w-0">
              <Rule id="paper-briefs">{p.inBrief}</Rule>
              {briefs.length ? briefs.map(([h, ls]) => (
                <div key={h} className="mb-5">
                  <h4 className="text-sm font-bold text-ink">{h}</h4>
                  <ul className="mt-1 divide-y divide-line">{ls.map((l) => <Line key={l.id} l={l} />)}</ul>
                </div>
              )) : <p className="text-[15px] text-muted">{p.quiet}</p>}
              {areas.length ? (
                <>
                  <h4 className="mt-6 mb-2 text-sm font-bold text-ink">{p.byArea}</h4>
                  <ul className="flex flex-wrap gap-1.5">
                    {areas.map((a) => <li key={a.area} className="flex items-center gap-1.5 text-sm text-ink-body"><FunctionChip fn={a.area} /><span className="tabular-nums">{p.cards(a.count)}</span></li>)}
                  </ul>
                </>
              ) : null}
            </aside>
          </div>

          {pull ? (
            <figure {...step()} className="mx-auto mt-10 max-w-3xl border-y border-line-strong py-7 text-center">
              <blockquote className="font-display text-[clamp(1.35rem,3vw,2rem)] leading-snug text-ink">
                <span className="sr-only">{copy.desk.quote}: </span>&ldquo;{pull.text}&rdquo;
              </blockquote>
              <figcaption className="mt-3 text-sm text-muted">{p.saidIn(pull.title)}</figcaption>
            </figure>
          ) : null}

          {stories.length ? (
            <section {...step()} aria-labelledby="paper-more" className="mt-10">
              <Rule id="paper-more">{p.more}</Rule>
              <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line md:grid-cols-3">
                {stories.map((s) => (
                  <article key={s.id} className="flex flex-col gap-2.5 bg-raised p-5">
                    <div className="flex flex-wrap gap-1.5"><Chip tone={TONE[s.kicker]}>{p.kicker[s.kicker]}</Chip><FunctionChip fn={s.area} /></div>
                    <h4><Headline s={s} className="text-[1.35rem] leading-tight" /></h4>
                    <p className="text-[15px] text-ink-body">{storyFacts(s)}</p>
                    {s.quote && s.id !== pull?.id ? <blockquote className="mt-auto text-[15px] text-muted italic"><span className="sr-only">{copy.desk.quote}: </span>&ldquo;{s.quote}&rdquo;</blockquote> : null}
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          <footer {...step()} className="mt-10 border-t border-ink pt-3 text-center text-sm text-muted">{p.footer}</footer>
        </article>
      ) : null}
    </dialog>,
    document.body,
  );
}
