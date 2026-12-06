// The /welcome landing page. It sits outside the app frame (AppShell renders it bare). Top to bottom: the hero with
// one card to approve, the line (one meeting moving through the desk), three steps, the playable desk with the AI
// help levels, where the desk reaches people beyond the board (More), the promises with the colleague view, and the closing plant. Motion is in welcome.css and is all off
// under reduced motion. Everything shown is made up; nothing on this page reads the desk.
import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck, Undo2, UserX } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { copy } from "@/ui/copy";
import { welcome as w } from "@/ui/copy/welcome";
import { judges } from "@/ui/copy/judges";
import { ColleagueView } from "./ColleagueView";
import { Hero } from "./Hero";
import { Line } from "./Line";
import { More } from "./More";
import { Playable } from "./Playable";
import "./welcome.css";

const PROMISE_ICONS: LucideIcon[] = [Lock, UserX, ShieldCheck];
const h2 = "font-display text-[clamp(24px,2.6vw,34px)] font-bold leading-tight text-ink";
const lede = "mb-7 mt-3 max-w-[60ch] text-lg leading-relaxed text-ink-body";
const sec = "py-12 md:py-16";

function Dot() { return <span className="text-laurel">.</span>; }

export default function WelcomePage() {
  return (
    <div className="wl-page">
    <div className="wl mx-auto w-full max-w-[1240px] px-[max(4vw,16px)]">
      <header className="flex items-center justify-between gap-3 py-5">
        <p className="font-display text-lg font-bold text-laurel">{copy.appName}</p>
        <nav className="flex flex-wrap items-center gap-2">
          <Link href="/features" className="wl-btn wl-btn-ghost" style={{ minHeight: 44, padding: "0 18px" }}>{w.features}</Link>
          <Link href="/judges" className="wl-btn wl-btn-ghost" style={{ minHeight: 44, padding: "0 18px" }}>{judges.footer}</Link>
          <Link href="/" className="wl-btn" style={{ minHeight: 44, padding: "0 18px" }}>{w.openDesk}</Link>
        </nav>
      </header>

      <main id="main">
        <Hero />

        <section aria-labelledby="line-title" className={sec}>
          <h2 id="line-title" className={h2}>{w.line.title}<Dot /></h2>
          <p className={lede}>{w.line.lede}</p>
          <Line />
        </section>

        <section aria-labelledby="steps-title" className={`wl-rv ${sec}`}>
          <h2 id="steps-title" className={h2}>{w.stepsTitle}<Dot /></h2>
          <ol className="mt-7 grid gap-8 md:grid-cols-3">
            {w.steps.map((s, i) => (
              <li key={s.title} className="wl-step">
                <i aria-hidden>{i + 1}</i>
                <h3 className="text-lg font-bold text-ink">{s.title}</h3>
                <p className="mt-1.5 leading-relaxed text-ink-body">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="play-title" className={`wl-rv ${sec}`}>
          <h2 id="play-title" className={h2}>{w.desk.title}<Dot /></h2>
          <p className={lede}>{w.desk.lede}</p>
          <Playable />
        </section>

        <section aria-labelledby="more-title" className={`wl-rv ${sec}`}>
          <h2 id="more-title" className={h2}>{w.more.title}<Dot /></h2>
          <p className={lede}>{w.more.lede}</p>
          <More />
        </section>

        <section aria-labelledby="promises-title" className={`wl-rv ${sec}`}>
          <h2 id="promises-title" className={h2}>{w.promisesTitle}<Dot /></h2>
          <ul className="mb-10 mt-6 flex list-none flex-wrap gap-2.5">
            {w.nevers.map((n) => <li key={n} className="wl-nope"><span>{n}</span><b>{w.never}</b></li>)}
          </ul>
          <ColleagueView />
          <ul className="mt-10 grid gap-4 md:grid-cols-3">
            {w.promises.map((p, i) => {
              const Icon = PROMISE_ICONS[i] ?? Undo2;
              return (
                <li key={p.title} className="wl-lift flex gap-4 rounded-xl border border-line bg-raised p-5 shadow-1">
                  <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-xl border border-line bg-laurel-soft text-laurel-ink"><Icon size={24} aria-hidden /></span>
                  <div>
                    <h3 className="text-lg font-bold text-ink">{p.title}</h3>
                    <p className="mt-1.5 leading-relaxed text-ink-body">{p.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="wl-band mt-8" data-testid="welcome-band">
          <div className="wl-band-in wl-rv flex flex-wrap items-end justify-between gap-x-10 gap-y-2 pt-12">
          <div className="pb-14">
            <p className="font-display text-[clamp(26px,3.4vw,42px)] font-bold leading-tight text-ink">{w.closing}<Dot /></p>
            <p className="mb-7 mt-3 max-w-[52ch] text-lg leading-relaxed text-ink-body">{w.closingHint}</p>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/?demo=1" className="wl-btn wl-btn-solid">{w.tryDemo}<ArrowRight size={18} aria-hidden /></a>
          </div>
          <div className="wl-plant ml-auto">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wl-vine" src="/sprig/plant/sprig-vine-stage-2.png" alt="" width={40} height={215} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="wl-pot" src="/sprig/plant/sprig-pot-1.png" alt={w.plantAlt} width={110} height={113} />
          </div>
          </div>
        </section>
        {/* Originator credit hidden until after Dec 7 (Mo). Restore: docs/product/landing-credit.md */}
      </main>
    </div>
    </div>
  );
}
