"use client";

// Unknown links land here inside the app frame, with a way back and a way to search.
import Link from "next/link";
import { Search, SunMedium } from "lucide-react";
import { openPalette } from "@/components/shell/CommandPalette";
import { Button, PageHeader } from "@/ui/kit";
import { errors } from "@/ui/copy/errors";

export default function NotFound() {
  return (
    <section className="max-w-[640px]">
      <PageHeader title={errors.notFound.title} subtitle={errors.notFound.body} />
      <div className="flex flex-wrap gap-2">
        <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-ink bg-ink px-3.5 text-[0.9375rem] font-semibold text-surface no-underline transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink active:bg-ink/80">
          <SunMedium size={18} aria-hidden />{errors.notFound.home}
        </Link>
        <Button icon={Search} onClick={openPalette}>{errors.notFound.search}</Button>
      </div>
    </section>
  );
}
