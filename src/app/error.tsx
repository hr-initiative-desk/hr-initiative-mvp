"use client";

// A render error in one page stays in that page: the rail, the drawer and the board data are untouched.
import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw, SunMedium } from "lucide-react";
import { Button, PageHeader } from "@/ui/kit";
import { errors } from "@/ui/copy/errors";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <section role="alert" className="max-w-[640px]">
      <PageHeader title={errors.crash.title} subtitle={errors.crash.body} />
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon={RotateCcw} onClick={reset}>{errors.crash.retry}</Button>
        <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong bg-raised px-3.5 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2">
          <SunMedium size={18} aria-hidden />{errors.crash.home}
        </Link>
      </div>
      {error.digest ? <p className="mt-4 text-sm text-muted">{errors.crash.ref(error.digest)}</p> : null}
    </section>
  );
}
