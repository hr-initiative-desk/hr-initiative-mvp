// The /judges page: a walkthrough for hackathon judges, in order, with links into the guest demo, plus what a sign in adds
// and how to ask Mo for access. Server-renderable, no client code. Copy lives in src/ui/copy/judges.ts.
import Link from "next/link";
import { ArrowLeft, ArrowRight, Mail, MessageCircle } from "lucide-react";
import { PageHeader, Panel } from "@/ui/kit";
import { judges as j } from "@/ui/copy/judges";

const link = "font-semibold text-laurel underline underline-offset-2 hover:text-ink";
const btn = "inline-flex min-h-11 max-w-full break-words items-center gap-1.5 rounded-lg border border-line-strong bg-raised px-4 text-sm font-semibold text-ink hover:border-muted";

export default function JudgesPage() {
  const s = j.signIn;
  return (
    <>
      <Link href="/welcome" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"><ArrowLeft size={14} aria-hidden />{j.back}</Link>
      <PageHeader title={j.title} subtitle={j.lede} />
      <div className="flex max-w-[78ch] flex-col gap-4">
        <nav aria-label={j.startHere} className="flex flex-wrap gap-2">
          {/* A full page load, so the demo desk starts fresh. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?demo=1" className={`${btn} border-laurel`}>{j.openDemo}<ArrowRight size={16} aria-hidden /></a>
          <Link href="/features" className={btn}>{j.features}</Link>
          <Link href="/guides" className={btn}>{j.guides}</Link>
        </nav>
        <p className="text-sm text-muted">{j.demoNote}</p>

        <ol aria-label={j.stepsTitle} className="flex flex-col gap-4">
          {j.steps.map((st, i) => (
            <li key={st.id} id={st.id} className="scroll-mt-20">
              <Panel as="div" title={`${j.step(i + 1)}: ${st.title}`}>
                <div className="flex flex-col gap-3">
                <p className="text-[0.9375rem] leading-relaxed text-ink-body">{st.why}</p>
                <p className="text-sm font-semibold text-ink">{j.howLabel}</p>
                <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-[0.9375rem] leading-relaxed text-ink-body">
                  {st.how.map((h) => <li key={h}>{h}</li>)}
                </ol>
                <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                  <a href={st.tryHref} className={btn}>{j.try}: {st.tryLabel}<ArrowRight size={14} aria-hidden /></a>
                  {st.more.map((m) => <Link key={m.href} href={m.href} className={link}>{m.label}</Link>)}
                </p>
                </div>
              </Panel>
            </li>
          ))}
        </ol>

        <Panel title={s.title} id="signin" domId="sign-in" className="scroll-mt-20">
          <div className="flex flex-col gap-3">
            <p className="text-[0.9375rem] leading-relaxed text-ink-body">{s.lede}</p>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-[0.9375rem] leading-relaxed text-ink-body">
              {s.items.map((it) => <li key={it.head}><strong className="text-ink">{it.head}.</strong> {it.body}</li>)}
            </ul>
            <p className="text-[0.9375rem] leading-relaxed text-ink-body">{s.works}</p>
            <p className="text-[0.9375rem] font-semibold leading-relaxed text-ink">{s.ask}</p>
            <p className="flex flex-wrap gap-2">
              <a href={`mailto:${s.email}`} className={btn}><Mail size={16} aria-hidden />{s.emailLabel}: {s.email}</a>
              <a href={s.whatsappHref} target="_blank" rel="noopener noreferrer" className={btn}><MessageCircle size={16} aria-hidden />{s.whatsappLabel}: {s.whatsapp}<span className="sr-only"> {j.newTab}</span></a>
            </p>
          </div>
        </Panel>
      </div>
    </>
  );
}
