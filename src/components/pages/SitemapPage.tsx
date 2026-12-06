"use client";

// Sitemap (/map), after Talent Brand Studio's: every page in the desk, grouped, with a search that narrows as you type.
// "/" jumps to the search, the convention most docs sites use. Every word comes from copy/sitemap.ts and renders as text.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Info, Lock, Search, Settings, Sprout, SunMedium, Wand2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Chip, IconTile, PageHeader, fieldClass, type Hue } from "@/ui/kit";
import { sitemap as S, type MapPage } from "@/ui/copy/sitemap";

const LOOK: Record<string, { icon: LucideIcon; hue: Hue }> = {
  desk: { icon: SunMedium, hue: "leaf" },
  today: { icon: Wand2, hue: "sun" },
  settings: { icon: Settings, hue: "iris" },
  sprig: { icon: Sprout, hue: "moss" },
  about: { icon: Info, hue: "sky" },
};

const norm = (s: string) => s.toLowerCase().normalize("NFKD");

/** The groups and pages that match a search; empty groups drop out. Exported for the unit test. */
export function filterMap(query: string) {
  const q = norm(query.trim());
  return S.groups
    .map((g) => ({ ...g, pages: g.pages.filter((p: MapPage) => (!q || norm(`${p.name} ${p.body} ${p.path} ${g.title}`).includes(q))) }))
    .filter((g) => g.pages.length > 0);
}

export default function SitemapPage() {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = filterMap(query);
  const total = groups.reduce((n, g) => n + g.pages.length, 0);

  return (
    <>
      <PageHeader title={S.title} subtitle={S.subtitle} />
      <div role="search" className="mb-6 flex max-w-[560px] flex-wrap items-center gap-x-3 gap-y-2">
        <div className="relative min-w-0 flex-1">
          <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input ref={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={S.search} placeholder={S.search}
            aria-describedby="map-count" data-testid="map-search" className={`${fieldClass} pl-10 pr-10 [&::-webkit-search-cancel-button]:hidden`} />
          {query ? (
            <button type="button" onClick={() => { setQuery(""); input.current?.focus(); }} aria-label={S.clear}
              className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted hover:bg-stone hover:text-ink">
              <X size={16} aria-hidden />
            </button>
          ) : null}
        </div>
        <p id="map-count" role="status" className="text-sm text-muted">
          {S.count(total)}<span className="hidden sm:inline"> · <kbd className="rounded-[2px] border border-line-strong bg-stone px-1.5 font-mono text-xs text-ink">/</kbd> {S.searchKey}</span>
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="max-w-[560px] rounded-lg border border-dashed border-line-strong bg-stone p-4 text-sm text-muted">{S.none(query.trim())}</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2" data-testid="map-groups">
          {groups.map((g) => {
            const look = LOOK[g.id] ?? LOOK.desk;
            return (
              <section key={g.id} aria-labelledby={`map-${g.id}`} className="panel-host min-w-0 rounded-xl border border-line bg-raised px-5 py-[18px] shadow-1">
                <h2 id={`map-${g.id}`} className="flex items-center gap-2.5 text-[1.0625rem] font-bold text-ink">
                  <IconTile icon={look.icon} hue={look.hue} />{g.title}
                </h2>
                <p className="mb-2 mt-1 text-sm text-muted">{g.blurb}</p>
                <ul className="stagger flex flex-col">
                  {g.pages.map((p) => (
                    <li key={p.path} className="border-t border-line first:border-t-0">
                      <Link href={p.path} aria-label={S.open(p.name)} className="map-link group -mx-2 flex min-h-11 items-start gap-3 rounded-lg px-2 py-2.5 no-underline transition-colors duration-150 hover:bg-stone focus-visible:bg-stone">
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <b className="text-[0.9375rem] text-ink">{p.name}</b>
                            <code className="rounded-[2px] bg-stone-2 px-1.5 py-px font-mono text-xs text-muted">{p.path.replace("-title", "")}</code>
                            {p.badge ? <Chip tone={p.badge === "signin" ? "neutral" : "laurel"} icon={p.badge === "signin" ? Lock : undefined}>{S.badges[p.badge]}</Chip> : null}
                          </span>
                          <span className="mt-0.5 block text-sm text-ink-body">{p.body}</span>
                        </span>
                        <ArrowRight size={18} aria-hidden className="map-arrow mt-0.5 shrink-0 text-muted group-hover:text-ink" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
