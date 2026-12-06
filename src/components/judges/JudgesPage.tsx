// The /judges page: a walkthrough for hackathon judges, in order, with links into the guest demo, plus what a sign in adds
// and how to ask Mo for access. Server-renderable, no client code. Copy lives in src/ui/copy/judges.ts.
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, ArrowRight, Bot, CalendarDays, FileText, Inbox, Lock, Mail, MessageCircle, Mic, Plug, Radio, Send, Sprout, UserPlus, Users, Wallet } from "lucide-react";
import { IconTile, PageHeader, Panel, type Hue } from "@/ui/kit";
import { judges as j } from "@/ui/copy/judges";

const link = "font-semibold text-laurel underline underline-offset-2 hover:text-ink";
const btn = "inline-flex min-h-11 max-w-full break-words items-center gap-1.5 rounded-lg border border-line-strong bg-raised px-4 text-sm font-semibold text-ink transition-colors duration-150 hover:border-muted hover:bg-stone";
const solid = "inline-flex min-h-11 max-w-full break-words items-center gap-1.5 rounded-lg border border-ink bg-ink px-4 text-sm font-semibold text-surface transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink";
const body = "text-[0.9375rem] leading-relaxed text-ink-body";

/** One icon and tint per step, in the order of j.steps. */
const STEP_LOOK: Record<string, [LucideIcon, Hue]> = {
  sealed: [Lock, "rose"], dial: [Sprout, "leaf"], mcp: [Plug, "iris"], notes: [FileText, "sky"],
  sources: [Inbox, "sky"], agent: [Bot, "plum"], room: [Radio, "clay"], edges: [Wallet, "sun"],
};
const SIGNIN_LOOK: [LucideIcon, Hue][] = [[Users, "plum"], [UserPlus, "plum"], [Send, "sun"], [CalendarDays, "sky"], [Mic, "clay"], [Plug, "iris"]];

export default function JudgesPage() {
  const s = j.signIn;
  return (
    <div className="mx-auto w-full max-w-[1240px]">
      <Link href="/welcome" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"><ArrowLeft size={14} aria-hidden />{j.back}</Link>
      <PageHeader title={j.title} subtitle={j.lede} />

      <div className="mb-8 flex flex-col gap-3 rounded-xl border border-line bg-raised px-5 py-4 shadow-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[70ch] text-sm leading-relaxed text-muted">{j.demoNote}</p>
        <nav aria-label={j.startHere} className="flex shrink-0 flex-wrap gap-2">
          {/* A full page load, so the demo desk starts fresh. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/?demo=1" className={solid}>{j.openDemo}<ArrowRight size={16} aria-hidden /></a>
          <Link href="/features" className={btn}>{j.features}</Link>
          <Link href="/guides" className={btn}>{j.guides}</Link>
        </nav>
      </div>

      <ol aria-label={j.stepsTitle} className="grid gap-4 lg:grid-cols-2">
        {j.steps.map((st, i) => {
          const [icon, hue] = STEP_LOOK[st.id] ?? [Sprout, "leaf" as Hue];
          return (
            <li key={st.id} id={st.id} className="flex scroll-mt-20">
              <Panel as="div" icon={icon} hue={hue} title={st.title} meta={j.step(i + 1)} className="flex w-full flex-col">
                <div className="flex flex-1 flex-col gap-3">
                  <p className={body}>{st.why}</p>
                  <div className="rounded-lg bg-stone px-4 py-3">
                    <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-muted">{j.howLabel}</p>
                    <ol className={`flex list-decimal flex-col gap-1 pl-5 ${body}`}>
                      {st.how.map((h) => <li key={h}>{h}</li>)}
                    </ol>
                  </div>
                  <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-sm">
                    <a href={st.tryHref} className={btn}>{j.try}: {st.tryLabel}<ArrowRight size={14} aria-hidden /></a>
                    {st.more.map((m) => <Link key={m.href} href={m.href} className={link}>{m.label}</Link>)}
                  </p>
                </div>
              </Panel>
            </li>
          );
        })}
      </ol>

      <Panel title={s.title} icon={Lock} hue="iris" id="signin" domId="sign-in" className="mt-8 scroll-mt-20">
        <div className="flex flex-col gap-4">
          <p className={body}>{s.lede}</p>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {s.items.map((it, i) => {
              const [icon, hue] = SIGNIN_LOOK[i] ?? [Plug, "iris" as Hue];
              return (
                <li key={it.head} className="flex gap-3 rounded-lg border border-line bg-surface p-4">
                  <IconTile icon={icon} hue={hue} />
                  <div className="min-w-0">
                    <p className="font-bold text-ink">{it.head}</p>
                    <p className="mt-1 text-sm leading-relaxed text-ink-body">{it.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-sm leading-relaxed text-muted">{s.works}</p>
          <div className="flex flex-col gap-3 rounded-lg border border-laurel bg-laurel-soft px-5 py-4">
            <p className="text-[0.9375rem] font-semibold leading-relaxed text-laurel-ink">{s.ask}</p>
            <p className="flex flex-wrap gap-2">
              <a href={`mailto:${s.email}`} className={solid}><Mail size={16} aria-hidden />{s.emailLabel}: {s.email}</a>
              <a href={s.whatsappHref} target="_blank" rel="noopener noreferrer" className={btn}><MessageCircle size={16} aria-hidden />{s.whatsappLabel}: {s.whatsapp}<span className="sr-only"> {j.newTab}</span></a>
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
