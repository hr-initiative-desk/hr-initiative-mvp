// Shared layout for the Privacy and Terms pages. Server-renderable, no client code.
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader, Panel } from "@/ui/kit";
import { legal } from "@/ui/copy/legal";

type Section = { h: string; p?: readonly string[]; ul?: readonly string[] };

export default function LegalPage({ title, lede, sections }: { title: string; lede: string; sections: readonly Section[] }) {
  return (
    <>
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"><ArrowLeft size={14} aria-hidden />{legal.back}</Link>
      <PageHeader title={title} subtitle={lede} />
      <div className="flex max-w-[78ch] flex-col gap-4">
        {sections.map((s) => (
          <Panel key={s.h} title={s.h}>
            {s.p?.map((t) => <p key={t} className="text-[0.9375rem] leading-relaxed text-ink-body">{t}</p>)}
            {s.ul ? <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed text-ink-body">{s.ul.map((t) => <li key={t}>{t}</li>)}</ul> : null}
          </Panel>
        ))}
        <p className="text-sm text-muted">{legal.updated}</p>
      </div>
    </>
  );
}
