"use client";

// The Guides page (/guides): Guides, Tips and Questions about the desk, shown on real screenshots of the fictional demo
// desk. An article's id is the hash (/guides#auto), so a helper tip, the Auto warning or a tour can link straight to an
// open answer. Every word comes from src/ui/copy/guides.ts and renders as text. Motion says what changed (an article
// opening, a deep link landing) and is off under reduced motion (globals.css, "Guides").
import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown, CircleHelp, Compass, FileText, Inbox, KanbanSquare, Lightbulb, Link2, ListChecks, Search, Sparkles, Sprout, ThumbsDown, ThumbsUp, Users, X, type LucideIcon } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { askTour } from "@/components/desk/Tour";
import { openGuidePicker } from "@/components/desk/Guide";
import { openFeedback } from "@/components/legal/FeedbackDialog";
import { SHELVES, TOPICS, articleById, filterArticles, shelfCount, type Article, type Block, type Shelf, type Topic } from "@/lib/guides/data";
import { guides as C } from "@/ui/copy/guides";
import { IconTile, type Hue } from "@/ui/kit";
import { Demo, HeatMap, Shot } from "./GuideMedia";

const SHELF_ICON: Record<Shelf, LucideIcon> = { guides: ListChecks, tips: Lightbulb, faq: CircleHelp };
const TOPIC_ICON: Record<Topic, LucideIcon> = { start: Compass, ai: Sparkles, sprig: Sprout, intake: Inbox, work: KanbanSquare, output: FileText, team: Users };
const TOPIC_HUE: Record<Topic, Hue> = { start: "sun", ai: "sky", sprig: "leaf", intake: "iris", work: "moss", output: "clay", team: "plum" };
const VOTE_KEY = "hrid-guides-votes-v1";

const readHash = () => {
  if (typeof window === "undefined") return "";
  try { return decodeURIComponent(window.location.hash.slice(1)); } catch { return ""; }
};

export default function GuidesPage() {
  const [shelf, setShelf] = useState<Shelf>("guides");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [landed, setLanded] = useState<string | null>(null);
  const searchId = useId();

  /** Open one article (switching shelf, clearing filters that hide it), scroll to it and mark where it landed. */
  const land = useCallback((id: string, scroll = true) => {
    const a = articleById(id);
    if (!a) return;
    setShelf(a.shelf);
    setTopic((t) => (t && t !== a.topic ? null : t));
    setQuery("");
    setOpen((s) => new Set(s).add(a.id));
    setLanded(a.id);
    if (scroll) requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(a.id)?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })));
  }, []);

  // A deep link (/guides#auto) opens its answer, now and whenever the hash changes.
  useEffect(() => {
    const go = () => { const h = readHash(); if (h) land(h); };
    queueMicrotask(go);
    window.addEventListener("hashchange", go);
    // A link to /guides#x pressed while already here (a helper tip, the Auto warning) changes the address with
    // pushState, which fires no hashchange: catch the press and land after the router has moved.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href^="/guides#"]');
      const id = a?.getAttribute("href")?.split("#")[1];
      if (id) setTimeout(() => land(id), 0);
    };
    document.addEventListener("click", onClick);
    return () => { window.removeEventListener("hashchange", go); document.removeEventListener("click", onClick); };
  }, [land]);
  useEffect(() => { if (!landed) return; const t = setTimeout(() => setLanded(null), 2200); return () => clearTimeout(t); }, [landed]);

  const { shown, elsewhere } = useMemo(() => filterArticles({ shelf, topic, query }), [shelf, topic, query]);
  const firstOther = elsewhere[0]?.shelf;
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const goTo = (id: string) => { history.replaceState(null, "", `#${id}`); land(id); };

  return (
    <div className="guides mx-auto max-w-[1180px]">
      {/* Hero: Sprig says hello, the title, the count of everything, and search. */}
      <header className="guides-hero mb-8 grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center">
        <div className="relative hidden sm:block">
          <Sprig size={104} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-3 sm:hidden"><Sprig size={56} /></div>
          <p className="guides-bubble relative mb-3 inline-block max-w-[46ch] rounded-xl border border-laurel bg-laurel-soft px-3.5 py-2 text-[0.9375rem] text-laurel-ink">{C.hello}</p>
          <h1 className="font-display text-[clamp(30px,3.2vw,42px)] font-bold leading-[1.05] tracking-[-0.01em] text-ink">{C.title}<span className="text-laurel">.</span></h1>
          <p className="mt-2 max-w-[68ch] text-muted">{C.lede}</p>
          <p className="mt-1 text-sm font-semibold text-ink-body tabular-nums">{C.stats(shelfCount("guides"), shelfCount("tips"), shelfCount("faq"))}</p>
          <div role="search" className="relative mt-4 max-w-2xl">
            <label htmlFor={searchId} className="sr-only">{C.searchLabel}</label>
            <Search aria-hidden size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id={searchId}
              type="search"
              value={query}
              placeholder={C.searchPlaceholder}
              onChange={(e) => setQuery(e.target.value)}
              data-testid="guides-search"
              className="min-h-12 w-full rounded-xl border border-line-strong bg-raised pl-11 pr-12 text-base text-ink shadow-1 transition-colors duration-150 placeholder:text-muted hover:border-muted focus-visible:border-laurel [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button type="button" aria-label={C.clearSearch} onClick={() => setQuery("")} className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-lg text-muted hover:bg-stone hover:text-ink">
                <X size={16} aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Start here: four numbered steps, each opening its guide. */}
      <section aria-labelledby="guides-path-title" className="mb-8">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
          <h2 id="guides-path-title" className="text-[1.0625rem] font-bold text-ink">{C.path.title}</h2>
          <p className="text-sm text-muted">{C.path.lede}</p>
        </div>
        <ol className="guides-path grid gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="guides-path">
          {C.path.steps.map((s, i) => (
            <li key={s.n} className="guides-path-step">
              <a href={`#${s.to}`} onClick={(e) => { e.preventDefault(); goTo(s.to); }}
                className="panel-host group grid h-full grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-xl border border-line bg-raised px-4 py-3.5 no-underline shadow-1 transition-colors duration-150 hover:border-laurel hover:bg-laurel-soft">
                <span aria-hidden className="guides-path-n row-span-2 grid size-9 place-items-center rounded-full border border-laurel bg-laurel-soft font-display text-lg font-bold text-laurel-ink">{s.n}</span>
                <span className="flex items-center gap-1.5 font-bold text-ink">{s.title}<ArrowRight size={15} aria-hidden className="text-laurel transition-transform duration-150 group-hover:translate-x-1" /></span>
                <span className="text-sm text-ink-body">{s.body}</span>
              </a>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17.5rem]">
        <div className="grid min-w-0 gap-4">
          {/* Shelves: Guides, Tips, Questions. Each says how many it holds. */}
          <div role="group" aria-label={C.shelvesLabel} className="grid grid-cols-3 gap-1 rounded-xl border border-line-strong bg-stone p-1 sm:inline-grid sm:w-max">
            {SHELVES.map((s) => {
              const Icon = SHELF_ICON[s];
              const on = s === shelf;
              return (
                <button key={s} type="button" aria-pressed={on} data-shelf={s} onClick={() => setShelf(s)}
                  className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 ${on ? "border-line-strong bg-raised text-ink shadow-1" : "border-transparent text-muted hover:bg-raised/70 hover:text-ink"}`}>
                  <Icon size={16} aria-hidden className={on ? "text-laurel" : ""} />
                  {C.shelves[s]}
                  <span className={`rounded-[2px] px-1.5 text-xs leading-5 tabular-nums ${on ? "bg-laurel-soft text-laurel-ink" : "bg-stone-2 text-muted"}`}>{shelfCount(s)}</span>
                </button>
              );
            })}
          </div>
          <p className="-mt-1 text-sm text-muted">{C.shelfHint[shelf]}. <span role="status" className="tabular-nums">{C.count(shown.length)}</span></p>

          {/* Topics: a chip each, the picked one marked with a tick as well as color. */}
          <div role="group" aria-label={C.topicsLabel} className="flex flex-wrap gap-2">
            {([null, ...TOPICS] as (Topic | null)[]).map((t) => {
              const on = topic === t;
              const Icon = t ? TOPIC_ICON[t] : null;
              return (
                <button key={t ?? "all"} type="button" aria-pressed={on} onClick={() => setTopic(on && t ? null : t)}
                  className={`relative inline-flex min-h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm font-semibold transition-colors duration-150 max-sm:min-h-11 ${on ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-line-strong bg-raised text-ink-body hover:border-muted hover:bg-stone"}`}>
                  {Icon ? <Icon size={15} aria-hidden /> : null}
                  {t ? C.topics[t] : C.allTopics}
                  {on ? <span aria-hidden className="guides-tick absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-laurel text-white"><Check size={11} strokeWidth={3} /></span> : null}
                </button>
              );
            })}
          </div>

          {shown.length === 0 ? (
            <div className="grid gap-3 rounded-xl border border-line bg-raised px-5 py-6 shadow-1">
              <div className="flex items-center gap-3"><Sprig size={44} still /><p className="min-w-0 font-semibold text-ink [overflow-wrap:anywhere]">{C.empty(query.length > 60 ? `${query.slice(0, 60)}...` : query)}</p></div>
              <p className="text-ink-body">{C.emptyNext}</p>
              <div className="flex flex-wrap gap-2">
                {firstOther ? <button type="button" onClick={() => setShelf(firstOther)} className="min-h-10 cursor-pointer rounded-lg border border-ink bg-ink px-3.5 font-semibold text-surface hover:bg-laurel-ink">{C.elsewhere(elsewhere.length)}</button> : null}
                {query || topic ? <button type="button" onClick={() => { setQuery(""); setTopic(null); }} className="min-h-10 cursor-pointer rounded-lg border border-line-strong bg-raised px-3.5 font-semibold text-ink hover:bg-stone">{C.clearFilters}</button> : null}
              </div>
            </div>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0" data-testid="guides-list">
              {shown.map((a, i) => <ArticleCard key={a.id} article={a} index={i} open={open.has(a.id)} landed={landed === a.id} onToggle={() => toggle(a.id)} onGo={goTo} />)}
            </ul>
          )}
          {shown.length > 0 && elsewhere.length > 0 && firstOther ? (
            <button type="button" onClick={() => setShelf(firstOther)} className="min-h-11 cursor-pointer justify-self-start text-sm font-semibold text-laurel-ink underline underline-offset-4">{C.elsewhere(elsewhere.length)}</button>
          ) : null}
        </div>

        <aside className="grid gap-4 lg:sticky lg:top-20">
          <nav aria-label={C.onPage} className="hidden rounded-xl border border-line bg-raised px-4 py-3.5 shadow-1 lg:block">
            <p className="mb-2 text-sm font-bold text-ink">{C.onPage}</p>
            <ul className="grid gap-0.5">
              {shown.map((a) => (
                <li key={a.id}>
                  <a href={`#${a.id}`} onClick={(e) => { e.preventDefault(); goTo(a.id); }} aria-current={open.has(a.id) ? "true" : undefined}
                    className="block rounded-md px-2 py-1.5 text-sm text-ink-body no-underline transition-colors duration-150 hover:bg-stone hover:text-ink aria-[current=true]:bg-laurel-soft aria-[current=true]:font-semibold aria-[current=true]:text-laurel-ink">{a.title}</a>
                </li>
              ))}
            </ul>
          </nav>
          <section aria-labelledby="guides-stuck-title" className="panel-host rounded-xl border border-laurel bg-laurel-soft px-4 py-4">
            <div className="mb-2 flex items-center gap-2.5"><Sprig size={40} still /><h2 id="guides-stuck-title" className="font-bold text-ink">{C.stuck.title}</h2></div>
            <p className="text-sm text-ink-body">{C.stuck.body}</p>
            <div className="mt-3 grid gap-2">
              <button type="button" onClick={askTour} className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-ink bg-ink px-3 text-sm font-semibold text-surface transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink"><Compass size={16} aria-hidden />{C.stuck.tour}</button>
              <button type="button" onClick={openGuidePicker} className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line-strong bg-raised px-3 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone"><Sprout size={16} aria-hidden />{C.stuck.daily}</button>
              <button type="button" onClick={openFeedback} aria-haspopup="dialog" className="min-h-9 cursor-pointer text-sm font-semibold text-laurel-ink underline-offset-4 hover:underline">{C.stuck.feedback}</button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function ArticleCard({ article: a, index, open, landed, onToggle, onGo }: { article: Article; index: number; open: boolean; landed: boolean; onToggle: () => void; onGo: (id: string) => void }) {
  const bodyId = useId();
  const [copied, setCopied] = useState<"ok" | "fail" | null>(null);
  useEffect(() => { if (!copied) return; const t = setTimeout(() => setCopied(null), 1800); return () => clearTimeout(t); }, [copied]);
  const share = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/guides#${a.id}`); setCopied("ok"); } catch { setCopied("fail"); }
  };
  return (
    <li id={a.id} data-article={a.id} data-open={open ? "" : undefined} data-landed={landed ? "" : undefined}
      className="guide-card panel-host scroll-mt-24 rounded-xl border border-line bg-raised shadow-1 transition-colors duration-200 data-[landed]:border-laurel data-[open]:border-line-strong">
      <h3 className="m-0">
        <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}
          className="group grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-4 py-3.5 text-left">
          <IconTile icon={TOPIC_ICON[a.topic]} hue={TOPIC_HUE[a.topic]} />
          <span className="min-w-0">
            <span className="block font-bold leading-snug text-ink group-hover:text-laurel-ink">{a.title}</span>
            <span className="mt-0.5 block text-xs text-muted">{C.topics[a.topic]} · {C.minutes(a.mins)}</span>
          </span>
          <ChevronDown size={18} aria-hidden className="text-muted transition-transform duration-200 group-aria-expanded:rotate-180" />
        </button>
      </h3>
      <div id={bodyId} className="guide-body grid" data-open={open ? "" : undefined} hidden={!open}>
        <div className="min-w-0 overflow-hidden">
          <div className="grid gap-4 border-t border-line px-4 pb-4 pt-4 sm:px-5">
            {a.blocks.map((b, i) => <BlockView key={i} block={b} />)}
            <footer className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line pt-3">
              {a.related.length ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-muted">{C.related}:</span>
                  {a.related.map((r) => {
                    const ra = articleById(r);
                    return ra ? (
                      <a key={r} href={`#${r}`} onClick={(e) => { e.preventDefault(); onGo(r); }} className="inline-flex min-h-8 items-center rounded-lg border border-line-strong bg-raised px-2.5 text-sm font-semibold text-ink no-underline transition-colors duration-150 hover:border-laurel hover:bg-laurel-soft hover:text-laurel-ink">{ra.title}</a>
                    ) : null;
                  })}
                </div>
              ) : null}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Vote id={a.id} />
                <button type="button" onClick={share} className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-raised px-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:bg-stone" data-copied={copied ?? undefined}>
                  {copied === "ok" ? <Check size={15} aria-hidden className="text-ok" /> : <Link2 size={15} aria-hidden />}
                  <span aria-live="polite">{copied === "ok" ? C.copied : copied === "fail" ? C.copyFailed : C.copyLink}</span>
                </button>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </li>
  );
}

function BlockView({ block: b }: { block: Block }) {
  if ("p" in b) return <p className="max-w-[72ch] text-ink-body">{b.p}</p>;
  if ("steps" in b) return (
    <ol className="guide-steps grid max-w-[72ch] gap-2.5">
      {b.steps.map((s, i) => (
        <li key={i} className="grid grid-cols-[28px_minmax(0,1fr)] gap-3 text-ink-body" style={{ animationDelay: `${i * 60}ms` }}>
          <span aria-hidden className="grid size-7 place-items-center rounded-full border border-laurel bg-laurel-soft text-sm font-bold text-laurel-ink">{i + 1}</span>
          <span className="pt-0.5">{s}</span>
        </li>
      ))}
    </ol>
  );
  if ("list" in b) return (
    <ul className="grid max-w-[72ch] gap-2">
      {b.list.map((s, i) => <li key={i} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2 text-ink-body"><Sprout size={16} aria-hidden className="mt-1 text-ok" /><span>{s}</span></li>)}
    </ul>
  );
  if ("note" in b) return (
    <aside className="guide-note grid max-w-[72ch] grid-cols-[40px_minmax(0,1fr)] items-start gap-3 rounded-xl border border-laurel bg-laurel-soft px-3.5 py-3">
      <Sprig size={40} still />
      <p className="pt-1 text-[0.9375rem] text-ink-body">{b.note}</p>
    </aside>
  );
  if ("shot" in b) return <Shot shot={b.shot} caption={b.caption} alt={b.alt} />;
  if ("demo" in b) return <Demo shot={b.demo} title={b.title} spots={b.spots} />;
  if ("heat" in b) return <HeatMap />;
  if ("try" in b) return (
    <Link href={b.try} className="group inline-flex min-h-10 items-center gap-2 justify-self-start rounded-lg border border-ink bg-ink px-3.5 font-semibold text-surface no-underline transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink">
      {b.label}<ArrowRight size={16} aria-hidden className="transition-transform duration-150 group-hover:translate-x-1" />
    </Link>
  );
  return null;
}

/** Was this helpful: remembered in this browser only, never sent anywhere. */
function Vote({ id }: { id: string }) {
  const [v, setV] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    try { const all = JSON.parse(localStorage.getItem(VOTE_KEY) ?? "{}"); const mine = all[id]; queueMicrotask(() => setV(mine === "up" || mine === "down" ? mine : null)); } catch { /* private mode */ }
  }, [id]);
  const pick = (next: "up" | "down") => {
    setV(next);
    try { const all = JSON.parse(localStorage.getItem(VOTE_KEY) ?? "{}"); all[id] = next; localStorage.setItem(VOTE_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  };
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-sm text-muted">{C.helpful}</span>
      <button type="button" aria-label={C.yes} aria-pressed={v === "up"} onClick={() => pick("up")} className="grid size-9 cursor-pointer place-items-center rounded-lg border border-line-strong bg-raised text-ink transition-colors duration-150 hover:border-ok hover:bg-ok-soft hover:text-ok aria-pressed:border-ok aria-pressed:bg-ok-soft aria-pressed:text-ok"><ThumbsUp size={15} aria-hidden /></button>
      <button type="button" aria-label={C.no} aria-pressed={v === "down"} onClick={() => pick("down")} className="grid size-9 cursor-pointer place-items-center rounded-lg border border-line-strong bg-raised text-ink transition-colors duration-150 hover:bg-stone aria-pressed:border-ink aria-pressed:bg-stone-2"><ThumbsDown size={15} aria-hidden /></button>
      <span role="status" className="text-sm text-ok">{v ? <span className="guide-thanks inline-block">{C.thanks}</span> : null}</span>
    </span>
  );
}

