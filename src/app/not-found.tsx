"use client";

// Unknown links land here inside the app frame, with a way back and a way to search.
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { copy } from "@/ui/copy";
import { Map as MapIcon, Search, SunMedium } from "lucide-react";
import { sitemap } from "@/ui/copy/sitemap";
import { openPalette } from "@/components/shell/CommandPalette";
import { Button, PageHeader } from "@/ui/kit";
import { errors } from "@/ui/copy/errors";

const noop = () => () => {};

export default function NotFound() {
  // The page is prerendered once for every unknown link, so the path is read after mount (reading it while rendering would not
  // match the prerendered HTML).
  const path = useSyncExternalStore(noop, () => window.location.pathname, () => "");
  // Next applies no metadata to its not-found page and writes the home title again after hydration, so the tab title is set here
  // and kept while this page is showing: a tester with five tabs can tell this one apart. The watcher is removed on leaving.
  useEffect(() => {
    const want = `${errors.notFound.title} · ${copy.appName}`;
    const set = () => { if (document.title !== want) document.title = want; };
    set();
    const el = document.querySelector("title");
    const watch = new MutationObserver(set);
    if (el) watch.observe(el, { childList: true, characterData: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return (
    <section className="max-w-[640px]">
      <PageHeader title={errors.notFound.title} subtitle={errors.notFound.body} />
      {path ? <p className="mb-4 max-w-full text-sm text-muted">{errors.notFound.asked} <code className="break-all rounded-[2px] bg-stone-2 px-1.5 py-0.5 font-mono text-ink">{path}</code></p> : null}
      <div className="flex flex-wrap gap-2">
        <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-ink bg-ink px-3.5 text-[0.9375rem] font-semibold text-surface no-underline transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink active:bg-ink/80">
          <SunMedium size={18} aria-hidden />{errors.notFound.home}
        </Link>
        <Button icon={Search} onClick={openPalette}>{errors.notFound.search}</Button>
        <Link href="/map" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong bg-raised px-3.5 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
          <MapIcon size={18} aria-hidden />{sitemap.notFound}
        </Link>
      </div>
    </section>
  );
}
