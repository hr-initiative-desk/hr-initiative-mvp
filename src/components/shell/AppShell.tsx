"use client";

// The app frame from the Version 3 mockup: an ink side rail with the four pages, the live room, the projects
// and the viewer controls. On a phone the rail becomes a top bar. Pages render inside <main>.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { legal } from "@/ui/copy/legal";
import { sitemap as sitemapCopy } from "@/ui/copy/sitemap";
import { roadmap as roadmapCopy } from "@/ui/copy/roadmap";
import { features as featuresCopy } from "@/ui/copy/features";
import { judges as judgesCopy } from "@/ui/copy/judges";
import FeedbackDialog, { openFeedback } from "@/components/legal/FeedbackDialog";
import { BookOpen, Compass, Inbox, KanbanSquare, LayoutGrid, LayoutList, Radio, RotateCcw, Search, Settings, Sparkles, SunMedium, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { CompanyAsk } from "@/components/desk/Company";
import AuthControls from "@/components/AuthControls";
import CompanySwitcher from "@/components/company/CompanySwitcher";
import { RailProjects } from "@/components/desk/Projects";
import { DocumentStudio } from "@/components/desk/Documents";
import ItemDrawer from "@/components/desk/ItemDrawer";
import { TourOverlay, askTour } from "@/components/desk/Tour";
import { SprigDo } from "@/components/desk/SprigDo";
import { GuideOverlay, GuidePicker, GuideSwitch } from "@/components/desk/Guide";
import { SprigWatch } from "@/components/desk/SprigBuddy";
import { AgenticDial } from "@/components/desk/AgenticDial";
import { PopOutSprigButton, SprigPopHost } from "@/components/desk/SprigPop";
import { guide as guideCopy } from "@/ui/copy/guide";
import { backendMode } from "@/lib/config";
import { copy } from "@/ui/copy";
import CommandPalette, { openPalette } from "@/components/shell/CommandPalette";
import UndoToast from "@/components/shell/UndoToast";
import RoomCallToast from "@/components/shell/RoomCallToast";
import RoomCallsSync from "@/components/shell/RoomCallsSync";
import Landing from "@/components/shell/Landing";
import A11yMenu from "@/components/shell/A11yMenu";
import OfflinePill from "@/components/shell/OfflinePill";
import WhatsNew, { openWhatsNew } from "@/components/shell/WhatsNew";
import { whatsNew } from "@/ui/copy/whatsNew";
import { useView } from "@/components/shell/useView";
import { view as viewCopy } from "@/ui/copy/view";
import { palette } from "@/ui/copy/palette";
import { DrawnCheck, RunProgress } from "@/ui/kit";
import { HelpTip } from "@/components/shell/HelpTip";
import { guides as guidesCopy } from "@/ui/copy/guides";
import { ReminderBell, ReminderEngine } from "@/components/desk/Reminders";

type NavKey = "today" | "intake" | "work" | "people" | "room";
const NAV: { key: NavKey; href: string; icon: LucideIcon }[] = [
  { key: "today", href: "/", icon: SunMedium },
  { key: "intake", href: "/intake", icon: Inbox },
  { key: "work", href: "/work", icon: KanbanSquare },
  { key: "people", href: "/people", icon: Users },
  { key: "room", href: "/room", icon: Radio },
];
// One warm hue per page, light enough to read on the ink rail (each pairs with its label, never color alone).
const NAV_HUE: Record<NavKey, string> = { today: "#F0C57A", intake: "#6EC3E0", work: "#7FD3A2", people: "#B993DB", room: "#F29B72" };
const label = (k: NavKey) => (k === "room" ? copy.nav.room : copy.nav[k]);

export default function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const desk = useDesk();
  const [view, setView] = useView();
  // The page a visit started on: it is already painted, so only pages moved to afterwards fade in.
  const [firstPath] = useState(path);
  // Motion is for changes, not for the first paint: arm it once the desk has settled.
  useEffect(() => { const t = setTimeout(() => document.documentElement.setAttribute("data-ready", ""), 1200); return () => clearTimeout(t); }, []);
  const current = NAV.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href)))?.key;
  const waiting = desk.proposals.length;
  const guest = desk.mode === "guest";

  // Compact (top bar): on a phone the five pages share the row, icon over a short label, so none hides off screen.
  // From sm up the row has room for icon and label side by side.
  const nav = (compact: boolean) => (
    <nav aria-label={copy.nav.label} data-tour="nav" className={compact ? "grid grid-cols-5 gap-1 sm:flex sm:overflow-x-auto" : "flex flex-col gap-0.5"}>
      {NAV.map(({ key, href, icon: Icon }) => (
        <Link
          key={key}
          href={href}
          title={copy.nav.hints[key]}
          aria-current={current === key ? "page" : undefined}
          className={`relative flex min-h-[42px] min-w-0 shrink-0 items-center rounded-lg border font-semibold no-underline transition-colors ${
            compact ? "flex-col justify-center gap-0.5 px-1 py-1 text-xs sm:flex-row sm:gap-3 sm:px-2.5 sm:py-0 sm:text-base" : "gap-3 px-2.5"
          } ${
            current === key ? "border-rail-line bg-rail-sel text-on-rail" : "border-transparent text-on-rail-muted hover:bg-rail-hover hover:text-on-rail"
          }`}
        >
          <Icon size={18} aria-hidden className="rail-icon shrink-0" style={{ color: NAV_HUE[key] }} />
          <span className={compact ? "max-w-full text-center leading-tight sm:text-left" : undefined}>{label(key)}</span>
          {key === "intake" && waiting ? <b className={`rounded-[2px] bg-[#D9B45E] px-1.5 text-xs leading-5 text-[#16181C] ${compact ? "absolute right-0.5 top-0.5 leading-4 sm:static sm:ml-auto sm:leading-5" : "ml-auto"}`}>{waiting}</b> : null}
        </Link>
      ))}
    </nav>
  );

  const viewer = guest ? (
    <div data-tour="viewer">
      <p className="mb-1.5 px-2.5 text-[0.8125rem] text-on-rail-muted">{copy.desk.viewingAs}</p>
      <div role="radiogroup" aria-label={copy.desk.viewingAs} className="grid grid-cols-2 rounded-lg border border-[#2E3239] bg-rail-2 p-[3px]">
        {(["you", "colleague"] as const).map((w) => (
          <button
            key={w}
            role="radio"
            aria-checked={desk.who === w}
            onClick={() => desk.setWho(w)}
            className={`min-h-9 rounded-md border px-2 text-sm font-semibold transition-colors ${
              desk.who === w ? (w === "colleague" ? "border-[#5E2A38] bg-[#3A1E27] text-[#F2EEE6]" : "border-rail-line bg-rail-sel text-[#F2EEE6]") : "border-transparent text-on-rail-muted"
            }`}
          >
            {w === "you" ? copy.nav.viewingYou : copy.nav.viewingColleague}
          </button>
        ))}
      </div>
    </div>
  ) : null;

  const density = (
    <div>
      <p className="mb-1.5 px-2.5 text-[0.8125rem] text-on-rail-muted">{viewCopy.label}</p>
      <div role="group" aria-label={viewCopy.label} className="grid grid-cols-2 rounded-lg border border-[#2E3239] bg-rail-2 p-[3px]">
        {(["simple", "full"] as const).map((v) => (
          <button
            key={v}
            aria-pressed={view === null ? undefined : view === v}
            onClick={() => setView(v)}
            className={`min-h-9 cursor-pointer rounded-md border px-2 text-sm font-semibold transition-colors duration-150 ${view === v ? "border-rail-line bg-rail-sel text-[#F2EEE6]" : "border-transparent text-on-rail-muted hover:text-on-rail"}`}
          >
            {v === "simple" ? viewCopy.simple : viewCopy.full}
          </button>
        ))}
      </div>
    </div>
  );

  const railBtn = "inline-flex min-h-[38px] flex-1 items-center justify-center gap-2 rounded-lg border border-[#2E3239] text-sm text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45";
  const tools = (
    <div className="flex flex-wrap gap-2">
      <button className={railBtn} onClick={askTour} data-tour-start title={copy.tour.buttonLabel}><Compass size={16} aria-hidden />{copy.tour.button}</button>
      <Link href="/guides" title={guidesCopy.navHint} aria-current={path.startsWith("/guides") ? "page" : undefined} data-testid="rail-guides" className={`${railBtn} no-underline ${path.startsWith("/guides") ? "border-rail-line bg-rail-sel text-on-rail" : ""}`}><BookOpen size={16} aria-hidden />{guidesCopy.nav}</Link>
      <Link href="/settings" aria-current={path.startsWith("/settings") ? "page" : undefined} className={`${railBtn} basis-full no-underline ${path.startsWith("/settings") ? "border-rail-line bg-rail-sel text-on-rail" : ""}`}><Settings size={16} aria-hidden />{copy.settings.nav}</Link>
      {guest ? <span className="flex flex-1 items-center gap-1.5"><button className={railBtn} onClick={() => desk.reset()}><RotateCcw size={16} aria-hidden />{copy.desk.reset}</button><HelpTip tip="resetDemo" onRail /></span> : null}
      {guest ? <button className={`${railBtn} basis-full`} disabled={desk.demoBusy} onClick={() => desk.loadDemo()}><Sparkles size={16} aria-hidden />{desk.demoBusy ? copy.demo.loading : copy.demo.load}</button> : null}
      {/* Started from the rail: its progress shows right here (Today and Settings show their own next to their button). */}
      {guest && desk.demoRun && path !== "/" && !path.startsWith("/settings") ? <RunProgress compact className="basis-full" run={desk.demoRun} /> : null}
    </div>
  );

  const footer = (
    <footer aria-label={legal.nav.label} className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4 text-sm">
      {([["/welcome", legal.nav.about], ["/features", featuresCopy.footer], ["/judges", judgesCopy.footer], ["/map", sitemapCopy.footer], ["/roadmap", roadmapCopy.footer], ["/privacy", legal.nav.privacy], ["/terms", legal.nav.terms]] as const).map(([href, label]) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined} className="font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">{label}</Link>
      ))}
      {/* Feedback opens a dialog over the page rather than leaving it. */}
      <button type="button" onClick={openFeedback} aria-haspopup="dialog" className="cursor-pointer font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">{legal.nav.feedback}</button>
      <button type="button" onClick={openWhatsNew} aria-haspopup="dialog" className="cursor-pointer font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">{whatsNew.open}</button>
      <FeedbackDialog />
      <WhatsNew />
      <CompanyAsk />
    </footer>
  );

  // Sprig as her own app (/sprig, the installed app and the desktop app's window): just Sprig, no rail or bars.
  if (path === "/sprig" || path.startsWith("/sprig/")) // The desktop app keeps its own storage, so it runs its own reminder engine (count only, no system notices, no calendar sync).
  // /sprig in a browser shares the desk's storage and reads what the desk's engine fires.
  if (path === "/sprig" || path.startsWith("/sprig/")) return <>{children}<SprigPopHost /><RoomCallsSync />{path === "/sprig/desktop" ? <ReminderEngine sync={false} /> : null}</>;

  // The landing page stands on its own, without the rail.
  if (path === "/welcome" || path === "/features" || path.startsWith("/oauth/")) {
    return (
      <>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2 focus:text-ink">{copy.skipToContent}</a>
        {children}
        <div className="mx-auto w-full max-w-[1240px] px-[max(4vw,16px)] pb-10">{footer}</div>
      </>
    );
  }

  const who = desk.personName ?? (guest ? `${desk.actor.name}, ${copy.nav.guestName}` : "");

  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2 focus:text-ink">
        {copy.skipToContent}
      </a>
      <div className="min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Side rail (desktop) */}
        <aside className="sticky top-0 z-[70] hidden h-dvh flex-col gap-6 overflow-y-auto bg-rail px-3.5 py-5 text-on-rail lg:flex">
          <div className="px-2">
            <p className="font-display text-lg font-bold leading-tight tracking-[0.01em] text-[#D9B45E]">{copy.appName}</p>
            {who ? <p className="mt-1 text-[0.8125rem] font-medium text-on-rail-muted">{who}</p> : null}
          </div>
          <CompanySwitcher />
          <A11yMenu />
          <button onClick={openPalette} title={palette.open} aria-keyshortcuts="Control+K Meta+K" className="flex min-h-[38px] w-full cursor-pointer items-center gap-2.5 rounded-lg border border-[#2E3239] px-2.5 text-sm text-on-rail-muted transition-colors duration-150 hover:bg-rail-hover hover:text-on-rail active:bg-rail-sel">
            <Search size={16} aria-hidden />{palette.railButton}<kbd aria-hidden className="ml-auto rounded border border-[#3A3D44] px-1.5 font-sans text-xs">{palette.railKey}</kbd>
          </button>
          {nav(false)}
          <RailProjects />
          <div className="mt-auto flex flex-col gap-2.5">
            {density}
            {viewer}
            {tools}
            <div className="flex items-center justify-between gap-2 px-1">
              {/* The badge follows what this tab is doing, not what the server offers: a guest on a live site is still in demo mode. */}
              <span data-testid="mode-badge" className={`rounded-[2px] border px-1.5 py-0.5 text-xs font-semibold ${desk.mode === "live" ? "border-[#D9B45E] text-[#D9B45E]" : desk.mode === "guest" ? "border-[#F0A0A0] bg-[#5A1F1F] text-[#FFD9D9]" : "border-[#3A3D44] text-on-rail-muted"}`}>
                {desk.mode === "live" ? copy.auth.liveBadge : desk.mode === "guest" ? copy.auth.demoBadge : copy.auth.loadingBadge}
              </span>
              {/* The version chip opens What's new (a Builder Journal port): how much shipped, one press away. */}
              <button type="button" onClick={openWhatsNew} aria-haspopup="dialog" aria-label={whatsNew.chipLabel} title={whatsNew.chipLabel} className="mr-auto cursor-pointer rounded-[2px] border border-[#3A3D44] px-1.5 py-0.5 font-mono text-xs text-on-rail-muted transition-colors duration-150 hover:border-[#D9B45E] hover:text-on-rail">{whatsNew.chip}</button>
              {backendMode ? <AuthControls /> : null}
            </div>
          </div>
        </aside>

        {/* Top bar (phone and tablet) */}
        <header className="bg-rail px-3 pb-2 pt-3 text-on-rail lg:hidden">
          {/* Wraps instead of running off screen when the text size is turned up. */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-display text-base font-bold text-[#D9B45E]">{copy.appName}</p>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
              <A11yMenu compact />
              <ReminderBell compact />
              <button className="inline-flex size-9 items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel" onClick={openPalette} aria-label={palette.open}><Search size={16} aria-hidden /></button>
              <button className="inline-flex size-9 items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel" onClick={() => setView(view === "full" ? "simple" : "full")} aria-label={viewCopy.fullToggle} aria-pressed={view === "full"}>{view === "full" ? <LayoutList size={16} aria-hidden /> : <LayoutGrid size={16} aria-hidden />}</button>
              <button className="inline-flex size-9 items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45" onClick={askTour} data-tour-start aria-label={copy.tour.buttonLabel}><Compass size={16} aria-hidden /></button>
              <Link href="/guides" aria-label={guidesCopy.nav} aria-current={path.startsWith("/guides") ? "page" : undefined} className="inline-flex size-9 items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel"><BookOpen size={16} aria-hidden /></Link>
              <Link href="/settings" aria-label={copy.settings.nav} aria-current={path.startsWith("/settings") ? "page" : undefined} className="inline-flex size-9 items-center justify-center rounded-lg border border-[#2E3239] text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45"><Settings size={16} aria-hidden /></Link>
              {backendMode ? <AuthControls /> : null}
            </div>
          </div>
          <div className="mt-2"><CompanySwitcher compact /></div>
          <div className="mt-2">{nav(true)}</div>
          <div className="mt-2 flex flex-wrap items-center justify-end gap-x-4 gap-y-2"><OfflinePill compact /><AgenticDial compact /><GuideSwitch /><PopOutSprigButton /></div>
          {guest ? (
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              {viewer}
              <div className="flex gap-2">
                <button className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2E3239] px-3 text-sm text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45" disabled={desk.demoBusy} onClick={() => desk.loadDemo()} aria-label={copy.demo.load}><Sparkles size={16} aria-hidden /><span className="sr-only sm:not-sr-only">{copy.demo.short}</span></button>
                <button className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#2E3239] px-3 text-sm text-on-rail-muted hover:bg-rail-hover hover:text-on-rail cursor-pointer transition-colors duration-150 active:bg-rail-sel disabled:pointer-events-none disabled:opacity-45" onClick={() => desk.reset()}><RotateCcw size={16} aria-hidden />{copy.desk.reset}</button>
              </div>
            </div>
          ) : null}
        </header>

        <div className="min-w-0">
          {/* Top bar (desktop): the AI help dial and the Guide switch live here, always in reach. */}
          <section aria-label={guideCopy.barLabel} className="sticky top-0 z-[60] hidden items-center justify-end border-b border-line bg-surface px-[max(3vw,16px)] py-2.5 lg:flex lg:gap-5"><span className="mr-auto"><OfflinePill /></span><AgenticDial /><GuideSwitch /><PopOutSprigButton /><ReminderBell /></section>
          <main id="main" className="mx-auto w-full max-w-[1800px] px-[max(3vw,16px)] pb-16 pt-[clamp(20px,3vw,40px)]">
            <p role="status" aria-live="polite" className="empty:hidden">
              {desk.notice && !desk.notice.undo && !desk.notice.back ? (
                <span key={desk.notice.text} className={`notice-in mb-4 flex items-start gap-2 rounded-lg border px-3 py-2 text-sm text-ink ${desk.notice.tone === "ok" ? "border-laurel/40 bg-laurel-soft" : "border-porphyry-line bg-porphyry-soft"}`}>
                  {desk.notice.tone === "ok" ? <span aria-hidden className="mt-px grid size-5 shrink-0 place-items-center rounded-full bg-laurel text-surface"><DrawnCheck className="size-3" delay={100} /></span> : null}
                  <span className="min-w-0">{desk.notice.text}</span>
                </span>
              ) : null}
              {/* An undoable change speaks here too, so screen readers hear it once; the toast below carries the button. */}
              {desk.notice?.undo || desk.notice?.back ? <span className="sr-only">{desk.notice.text}</span> : null}
            </p>
            {["/", "/intake", "/work"].includes(path) ? <p data-simple-only className="mb-4 flex flex-wrap items-center gap-x-2 text-sm text-muted">
              {viewCopy.hint}
              <button onClick={() => setView("full")} className="cursor-pointer font-semibold text-ink underline underline-offset-2 hover:text-laurel-ink">{viewCopy.hintAction}</button>
            </p> : null}
            {/* Keyed by page, so moving between pages fades the new one in (opacity only: a transform here would trap fixed dialogs). */}
            <div key={path} className={path !== firstPath ? "page-in" : undefined}>{children}</div>
            {footer}
          </main>
          <ItemDrawer />
          <DocumentStudio />
          <TourOverlay />
          <GuidePicker />
          <SprigWatch />
          <SprigDo />
          <GuideOverlay />
          <CommandPalette />
          <UndoToast />
          <ReminderEngine />
          <RoomCallToast />
          <RoomCallsSync />
          <SprigPopHost />
          <Landing />
        </div>
      </div>
    </>
  );
}
