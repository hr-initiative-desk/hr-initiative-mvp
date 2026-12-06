"use client";

// Pop out Sprig (spike build plan step 4): the Sprig helper in its own small window that stays on top of other apps while
// the desk tab is open. It uses Document Picture-in-Picture (Chrome and Edge 116+), so the button is hidden where that API is missing.
// The window is Sprig herself (like the installed app, desktop/sprig/index.html): a big living character on paper, a speech
// line above her, and a menu bubble she opens when pressed. It shows counts only (never a card or proposal title), a link to the Live Room, a note box that goes to Intake as
// proposals a person approves (the same readNotes path Intake uses), and a manual Quiet mode. Listening is push to talk:
// it starts on a press of Talk and ends on Stop, after 60 seconds, or when the window closes.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Bell, BellOff, BellRing, CalendarPlus, Gauge, Inbox, LogIn, Mic, PenLine, PictureInPicture2, Radio, Send, Square, X, type LucideIcon } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { useDesk } from "@/components/desk/DeskProvider";
import { canListen, useListen } from "@/components/desk/useVoice";
import { Button, Chip, fieldClass } from "@/ui/kit";
import { LAUGH_MS, LISTEN_MAX_MS, QUIET_KEY, SPRIG_PX, popStatus, speechLine, statusLabel, waitingCounts } from "@/lib/sprig/pop";
import { POP_SEEN_KEY, attentionOn } from "@/lib/sprig/promo";
import { sprigPop as t } from "@/ui/copy/sprigPop";
import { COMPACT, sizeFor, type SprigHost } from "@/lib/sprig/shell";
import { useAgentic } from "@/components/desk/useAgentic";
import { agentic } from "@/ui/copy/agentic";
import { SignInButton } from "@clerk/nextjs";
import { backendMode } from "@/lib/config";
import { useRoomCalls, whenText } from "@/components/shell/RoomCallToast";
import { useUnreadReminders } from "@/components/desk/Reminders";
import { dismissCall } from "@/lib/room/calls";
import { roomInvite as ri } from "@/ui/copy/roomInvite";

type DocPip = { requestWindow(o?: { width?: number; height?: number }): Promise<Window> };
const pipApi = (): DocPip | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { documentPictureInPicture?: DocPip }).documentPictureInPicture);

/* ---------- The window itself: one module-level store, so the header buttons and the portal host agree ---------- */
let pip: Window | null = null;
let opening = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const noop = () => () => {};

/** Copies the app's styles into the pop-out document, so Tailwind and the kit look the same there. */
function copyStyles(from: Document, to: Document) {
  for (const sheet of Array.from(from.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
      const el = to.createElement("style");
      el.textContent = css;
      if (sheet.media.mediaText) el.media = sheet.media.mediaText;
      to.head.appendChild(el);
    } catch {
      // A sheet the browser will not let us read: link it instead.
      if (sheet.href) { const l = to.createElement("link"); l.rel = "stylesheet"; l.href = sheet.href; to.head.appendChild(l); }
    }
  }
}

/** Mirrors <html> (font variables, light or dark, tone, text size) and keeps it in step while the window is open. */
function mirrorRoot(from: HTMLElement, to: HTMLElement): () => void {
  const sync = () => {
    to.className = from.className;
    for (const a of Array.from(to.attributes)) if (a.name.startsWith("data-")) to.removeAttribute(a.name);
    for (const a of Array.from(from.attributes)) if (a.name.startsWith("data-")) to.setAttribute(a.name, a.value);
  };
  sync();
  const mo = new MutationObserver(sync);
  mo.observe(from, { attributes: true });
  return () => mo.disconnect();
}

async function openPop() {
  const api = pipApi();
  if (!api || pip || opening) return;
  opening = true;
  let w: Window | null = null;
  try {
    w = await api.requestWindow({ width: COMPACT.width, height: COMPACT.height });
    w.document.title = t.windowTitle;
    copyStyles(document, w.document);
    const stop = mirrorRoot(document.documentElement, w.document.documentElement);
    w.document.documentElement.lang = document.documentElement.lang || "en";
    pip = w;
    w.addEventListener("pagehide", () => { stop(); if (pip === w) { pip = null; emit(); } }, { once: true });
    emit();
  } catch { /* refused (no user gesture, or the browser said no): the button stays, nothing breaks */
    if (w && pip !== w) { try { w.close(); } catch { /* already gone */ } } // never leave an orphan window behind
  } finally { opening = false; }
}
const closePop = () => { pip?.close(); };
export const togglePop = () => {
  if (pip) closePop();
  else { try { localStorage.setItem(POP_SEEN_KEY, "1"); } catch { /* private mode */ } void openPop(); }
};
/** True where the browser has Document Picture-in-Picture (Chrome and Edge 116+). */
export const popSupported = () => pipApi() !== undefined;
/** The same two facts the header button reads, for the Today call-out. */
export const usePopSupported = () => useSyncExternalStore(noop, popSupported, () => false);
export const usePopOpen = () => useSyncExternalStore(subscribe, () => pip !== null, () => false);

/** The header button. Not rendered at all where the browser has no Document Picture-in-Picture. Guests and first-time people get
 *  a filled look and a soft ring that pulses three times (off under reduced motion), until they have opened Sprig once. */
export function PopOutSprigButton({ className = "" }: { className?: string }) {
  const supported = usePopSupported();
  const open = usePopOpen();
  const desk = useDesk();
  const [attn, setAttn] = useState(false);
  useEffect(() => {
    let seen = false;
    try { seen = localStorage.getItem(POP_SEEN_KEY) === "1"; } catch { /* private mode: treat as new */ }
    const demo = new URLSearchParams(window.location.search).get("demo") === "1";
    const on = attentionOn(desk.mode, seen, demo);
    queueMicrotask(() => setAttn(on));
  }, [desk.mode]);
  if (!supported) return null;
  const loud = attn && !open;
  return (
    <Button
      data-testid="sprig-pop-button"
      data-tour="sprig-pop"
      data-state={open ? "open" : "closed"}
      data-attention={loud ? "true" : "false"}
      icon={PictureInPicture2}
      onClick={togglePop}
      title={open ? t.closeHint : t.openHint}
      className={`${open ? "border-laurel! bg-laurel-soft! text-laurel-ink!" : ""} ${loud ? "sprig-attn border-laurel! bg-laurel! text-surface! hover:border-laurel-ink! hover:bg-laurel-ink! active:bg-laurel!" : ""} ${className}`}
    >
      {open ? t.close : t.open}
    </Button>
  );
}

/** Renders Sprig into the pop-out window while it is open. Mounted once, inside the desk, so it reads the same data as every page. */
export function SprigPopHost() {
  const w = useSyncExternalStore(subscribe, () => pip, () => null);
  // Leaving the desk (a full reload or a sign-out) closes the window with it.
  useEffect(() => () => { pip?.close(); }, []);
  // The window starts small (Sprig and her speech line) and grows for the menu. Chrome allows resizeTo in the pop-out
  // only on a press, which opening the menu always is; where it refuses, the menu scrolls inside the small window.
  const fit = (open: boolean) => { const s = sizeFor(open); try { w?.resizeTo(s.width, s.height); } catch { /* refused: scroll */ } };
  return w ? createPortal(<SprigFace host="pip" onClose={closePop} onMenu={fit} />, w.document.body) : null;
}

/* ---------- What is inside ---------- */
const words = { clear: t.chipClear, quiet: t.chipQuiet, sealed: t.chipSealed, need: t.chipNeed, needOne: t.chipNeedOne };
const item = "inline-flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg border border-line-strong bg-surface px-3 text-[0.9375rem] font-semibold text-ink no-underline transition-colors duration-150 hover:border-muted hover:bg-stone active:bg-stone-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel";

type OpenLink = (url: string) => void;

/** Clerk's sign-in card, opened from Sprig. Only rendered in backend mode, where ClerkProvider wraps the app. */
function SprigSignIn({ onOpen }: { onOpen?: () => void }) {
  return (
    <SignInButton mode="modal">
      <button type="button" data-testid="sprig-pop-signin" onClick={onOpen} className="inline-flex min-h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-laurel bg-laurel px-3 text-sm font-semibold text-surface transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink active:bg-ink/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel">
        <LogIn size={16} aria-hidden />{t.app.signIn}
      </button>
    </SignInButton>
  );
}
function LinkRow({ href, icon: Icon, testId, title, openLink, onBefore, children }: { href: string; icon: LucideIcon; testId?: string; title?: string; openLink?: OpenLink; onBefore?: () => void; children: ReactNode }) {
  // Absolute, so it opens the desk even though this document is not the desk's own page.
  const abs = typeof window === "undefined" ? href : new URL(href, window.location.origin).href;
  // The desktop app opens links in the person's own browser (where their sign-in is), not inside Sprig's window.
  const onClick = openLink ? (e: React.MouseEvent) => { onBefore?.(); e.preventDefault(); openLink(abs); } : onBefore;
  return <a href={abs} target="_blank" rel="noopener" data-testid={testId} title={title} onClick={onClick} className={item}><Icon size={18} aria-hidden />{children}</a>;
}

/** Sprig herself: the speech line, the menu and the note box. The same face in the pop-out window, on /sprig and in the
 *  desktop app; `host` changes only the frame around her (see src/lib/sprig/shell.ts). */
export function SprigFace({ host, onClose, onMenu, openLink, onGrab, onSignIn }: {
  host: SprigHost;
  onClose: () => void;
  /** Called on every press that opens or closes the menu, so the window can grow or shrink. */
  onMenu?: (open: boolean) => void;
  openLink?: OpenLink;
  /** Desktop app: a press and drag on Sprig moves the window. */
  onGrab?: (e: React.PointerEvent) => void;
  /** Desktop app: called just before the sign-in card opens, so the window can make room for it. */
  onSignIn?: () => void;
}) {
  const desk = useDesk();
  // The desktop app keeps its own demo desk. Its links open the person's browser, which has a different (often empty) guest
  // desk, so they carry ?demo=1 and the browser opens the same fictional demo, with the same counts.
  const guest = desk.mode === "guest";
  const href = (path: string) => {
    if (host !== "desktop" || !guest) return path;
    const [p, hash] = path.split("#");
    return `${p}?demo=1${hash ? `#${hash}` : ""}`;
  };
  const { level } = useAgentic();
  const { shared, sealed } = waitingCounts(desk.proposals);
  const [quiet, setQuietState] = useState(() => { try { return localStorage.getItem(QUIET_KEY) === "1"; } catch { return false; } });
  const setQuiet = (q: boolean) => { setQuietState(q); try { localStorage.setItem(QUIET_KEY, q ? "1" : "0"); } catch { /* private mode: lasts for this window */ } };
  const status = popStatus(shared, sealed, quiet);
  const say = speechLine(status, { need: t.sayNeed, some: t.saySome });
  // A live room invite outranks the counts: Sprig says who is calling and offers Join (it shows even in Quiet, because a person asked).
  const call = useRoomCalls()[0];
  // Reminders that went off and are not read yet: a count only, so a sealed card never shows here (read them in the desk's bell).
  const { count: reminders, markRead: readReminders } = useUnreadReminders();

  // Sprig: pressing her (or Enter or Space on her) makes her laugh for 0.9 s and opens or closes the menu.
  const [menu, setMenu] = useState(false);
  const [laugh, setLaugh] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const laughTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (laughTimer.current) clearTimeout(laughTimer.current); }, []);
  const poke = () => {
    if (laughTimer.current) clearTimeout(laughTimer.current);
    setLaugh(true);
    laughTimer.current = setTimeout(() => setLaugh(false), LAUGH_MS);
    const next = !menu;
    setMenu(next);
    onMenu?.(next);
  };
  const sprigRef = useRef<HTMLButtonElement>(null);

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<"sent" | "failed" | "empty" | null>(null);
  const hear = (said: string) => { setText((cur) => (cur.trim() ? `${cur.trim()} ${said}` : said).slice(0, 4000)); setMsg(null); };
  const listen = useListen(hear);
  // Push to talk ends by itself: after a minute at most.
  useEffect(() => {
    if (!listen.listening) return;
    const id = setTimeout(listen.stop, LISTEN_MAX_MS);
    return () => clearTimeout(id);
  }, [listen.listening, listen.stop]);

  const send = async () => {
    if (!text.trim()) { setMsg("empty"); return; }
    if (listen.listening) listen.cancel();
    setSending(true); setMsg(null);
    // The same path as Intake's Read the notes: the reader, the sensitivity net and the grounding pass all apply, and the result
    // is a proposal that waits for a person's yes. Nothing reaches the board from here.
    const ok = await desk.readNotes({ notes: text.trim(), title: t.noteTitle, date: "", project: "" });
    setSending(false);
    if (ok) { setText(""); setMsg("sent"); } else setMsg("failed");
  };

  const intakeHref = typeof window === "undefined" ? href("/intake") : new URL(href("/intake"), window.location.origin).href;
  return (
    <div
      data-testid="sprig-pop" role="region" aria-label={t.windowLabel}
      data-host={host}
      onKeyDown={(e) => { if (e.key === "Escape" && menu) { setMenu(false); onMenu?.(false); sprigRef.current?.focus(); } }}
      className={`relative h-dvh overflow-hidden text-ink-body ${host === "desktop" ? "bg-transparent" : "bg-surface"}`}
    >
      {/* The state in words for a screen reader, whatever Sprig says out loud. */}
      <p role="status" aria-live="polite" data-testid="sprig-pop-chip" className="sr-only">{statusLabel(status, words)}</p>

      {/* Listening is shown whether or not the menu is open: Sprig never listens unseen. */}
      {listen.listening ? (
        <p role="alert" data-testid="sprig-pop-listening" className="absolute inset-x-3 top-3 z-20 inline-flex items-center gap-2 rounded-xl border border-porphyry-line bg-porphyry-soft px-3 py-2 text-sm font-semibold text-porphyry"><Mic size={16} aria-hidden /><span className="min-w-0 flex-1">{t.listening}</span><button type="button" data-testid="sprig-pop-listening-stop" onClick={listen.stop} className="shrink-0 rounded-lg border border-porphyry-line bg-surface px-2 py-1 text-xs font-semibold text-porphyry hover:bg-porphyry-soft focus-visible:outline-2 focus-visible:outline-offset-2">{t.talkStop}</button></p>
      ) : null}

      {/* Speech bubble: counts only. Hidden while the menu is open, and absent when quiet or when nothing waits. */}
      {call && !menu ? (
        <div data-testid="sprig-pop-call" className="sprig-bubble absolute inset-x-3 z-10 grid gap-1.5 rounded-xl border border-line-strong bg-raised px-3 py-2.5 shadow-[0_6px_18px_rgba(22,24,44,.14)]" style={{ bottom: SPRIG_PX + 18 }}>
          <span className="font-display text-base font-semibold text-porphyry">{ri.incoming(call.from)}{call.sample ? <span className="ml-1 text-xs font-normal text-muted">({ri.sampleTag})</span> : null}</span>
          <span data-testid="sprig-pop-call-when" className="text-sm text-ink-body">{whenText(call)}</span>
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1"><LinkRow href={href("/room")} icon={Radio} testId="sprig-pop-call-join" openLink={openLink} onBefore={() => dismissCall(call.id)}>{ri.join}</LinkRow></span>
            <button type="button" onClick={() => dismissCall(call.id)} aria-label={ri.dismissLabel} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:bg-stone hover:text-ink"><X size={16} aria-hidden /></button>
          </div>
        </div>
      ) : reminders > 0 && !quiet && !menu ? (
        <div data-testid="sprig-pop-reminder-bubble" className="sprig-bubble absolute inset-x-3 z-10 grid gap-1.5 rounded-xl border border-line-strong bg-raised px-3 py-2.5 shadow-[0_6px_18px_rgba(22,24,44,.14)]" style={{ bottom: SPRIG_PX + 18 }}>
          <span data-testid="sprig-pop-reminder-say" className="font-display text-base font-semibold text-porphyry">{t.reminderSay(reminders)}</span>
          <LinkRow href={href("/")} icon={BellRing} testId="sprig-pop-reminder-open" openLink={openLink} onBefore={host === "desktop" ? readReminders : undefined}>{t.remindersOpen}</LinkRow>
        </div>
      ) : say && !menu ? (
        <div data-testid="sprig-pop-say-bubble" className="sprig-bubble absolute inset-x-3 z-10 rounded-xl border border-line-strong bg-raised px-3.5 py-2.5 shadow-[0_6px_18px_rgba(22,24,44,.14)]" style={{ bottom: SPRIG_PX + 18 }}>
          <span data-testid="sprig-pop-say" className="font-display text-base font-semibold text-porphyry">{say}</span>
        </div>
      ) : null}

      {/* Menu bubble. The wrapper keeps the tail; the inner box scrolls if the window is short. */}
      {menu ? (
        <div id="sp-menu" data-testid="sprig-pop-menu" role="region" aria-label={t.menuLabel} className="sprig-bubble absolute inset-x-3 z-10 rounded-xl border border-line-strong bg-raised shadow-[0_6px_18px_rgba(22,24,44,.14)]" style={{ bottom: SPRIG_PX + 18 }}>
          <div className="grid gap-1.5 overflow-y-auto p-2" style={{ maxHeight: `calc(100dvh - ${SPRIG_PX + 18 + 12}px)` }}>
            {/* Guests on Sprig's own page or the desktop app: say plainly this is the demo desk, and offer sign-in for the real one. */}
            {guest && backendMode && host !== "pip" ? (
              <section data-testid="sprig-pop-demo-note" aria-label={t.app.demoLabel} className="grid gap-1.5 rounded-lg border border-warn bg-warn-soft p-2 text-sm text-ink">
                <p>{t.app.demoNote}</p>
                <SprigSignIn onOpen={onSignIn} />
              </section>
            ) : null}

            <LinkRow href={href("/room")} icon={Radio} testId="sprig-pop-room" title={t.roomHint} openLink={openLink}>{t.room}</LinkRow>

            <LinkRow href={href("/")} icon={reminders ? BellRing : Bell} testId="sprig-pop-reminders" title={t.remindersHint} openLink={openLink} onBefore={host === "desktop" ? readReminders : undefined}>
              {t.reminders}
              {reminders ? <Chip tone="seal" className="ml-auto border border-current"><span data-testid="sprig-pop-reminders-count">{reminders}</span></Chip> : null}
            </LinkRow>

            <LinkRow href={href("/settings#connections")} icon={CalendarPlus} testId="sprig-pop-calendar" title={t.calendarHint} openLink={openLink}>{t.calendar}</LinkRow>

            <button type="button" data-testid="sprig-pop-note-toggle" aria-expanded={noteOpen} aria-controls="sp-note" onClick={() => setNoteOpen((o) => !o)} title={t.noteToggleHint} className={item}>
              <PenLine size={18} aria-hidden />{t.noteOpen}
            </button>
            {noteOpen ? (
              <section id="sp-note" data-testid="sprig-pop-note" aria-label={t.noteLabel} className="grid gap-2 rounded-lg border border-line bg-surface p-2">
                <label htmlFor="sp-text" className="sr-only">{t.noteLabel}</label>
                <textarea id="sp-text" value={text} onChange={(e) => { setText(e.target.value); setMsg(null); }} placeholder={t.notePlaceholder} maxLength={4000} rows={2} className={`${fieldClass} min-h-[56px] resize-y py-1.5`} />
                {listen.listening && listen.heard ? <p className="text-sm text-muted"><span className="font-semibold">{t.heardLabel}: </span>{listen.heard}</p> : null}
                <p className="text-xs text-muted">{t.noteRule}</p>
                <div className="flex flex-wrap gap-2">
                  {canListen() ? (
                    <Button size="sm" data-testid="sprig-pop-talk" icon={listen.listening ? Square : Mic} onClick={listen.listening ? listen.stop : listen.start} className={listen.listening ? "border-porphyry! bg-porphyry-soft! text-porphyry!" : ""}>{listen.listening ? t.talkStop : t.talk}</Button>
                  ) : null}
                  <Button size="sm" variant="ghost" disabled={!text} onClick={() => { setText(""); setMsg(null); }}>{t.clear}</Button>
                </div>
                <Button size="sm" variant="primary" data-testid="sprig-pop-send" icon={Send} disabled={sending} onClick={() => void send()} className="w-full">{sending ? t.sending : t.send}</Button>
                <p role="status" aria-live="polite" data-testid="sprig-pop-msg" className="text-sm text-ink-body empty:hidden">
                  {msg === "sent" ? <>{t.sent} <a href={intakeHref} target="_blank" rel="noopener" className="font-semibold text-laurel-ink underline underline-offset-2">{t.sentLink}</a></> : msg === "failed" ? t.notSent : msg === "empty" ? t.empty : listen.note ?? ""}
                </p>
              </section>
            ) : null}

            <LinkRow href={href("/intake")} icon={Inbox} testId="sprig-pop-intake" openLink={openLink}>
              {t.needsYes}
              {!quiet ? <Chip tone={shared > 0 ? "seal" : "neutral"} className="ml-auto border border-current"><span data-testid="sprig-pop-count">{shared}</span></Chip> : null}
            </LinkRow>

            {/* The AI help level she works under: a note sent from here becomes proposals that follow the same heat map. */}
            <LinkRow href={href("/")} icon={Gauge} testId="sprig-pop-level" title={t.app.aiHelpHint} openLink={openLink}>
              {t.app.aiHelp}
              <span data-testid="sprig-pop-level-name" data-level={level} className={`ml-auto rounded-[2px] border px-1.5 text-xs leading-5 ${level === "lineup" ? "border-porphyry-line bg-porphyry-soft text-porphyry" : "border-line-strong text-muted"}`}>{agentic.levels[level].name}</span>
            </LinkRow>

            <button type="button" role="switch" aria-checked={quiet} data-testid="sprig-pop-quiet" onClick={() => setQuiet(!quiet)} title={t.quietHint} className={item}>
              {quiet ? <BellOff size={18} aria-hidden /> : <Bell size={18} aria-hidden />}
              {t.quiet}
              <span className={`ml-auto rounded-[2px] border px-1.5 text-xs leading-5 ${quiet ? "border-warn bg-warn-soft text-warn" : "border-line-strong text-muted"}`}>{quiet ? t.quietState.on : t.quietState.off}</span>
            </button>

            <button type="button" data-testid="sprig-pop-close" onClick={onClose} className={item}><X size={18} aria-hidden />{t.close}</button>
          </div>
        </div>
      ) : null}

      {/* Sprig herself: the whole interface. Enter and Space work because she is a real button. */}
      <button
        ref={sprigRef} type="button" data-testid="sprig-pop-sprig" data-laugh={laugh ? "true" : "false"}
        aria-label={t.sprigButton} aria-expanded={menu} aria-controls="sp-menu" onClick={poke} onPointerDown={onGrab}
        className={`absolute bottom-2 right-2 grid cursor-pointer place-items-center rounded-xl border-0 bg-transparent p-0 drop-shadow-[0_6px_8px_rgba(22,24,44,.22)] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel ${host === "desktop" ? "" : "hover:bg-stone active:bg-stone-2"}`}
        style={{ width: SPRIG_PX, height: SPRIG_PX }}
      >
        <Sprig size={SPRIG_PX} laugh={laugh} />
      </button>
    </div>
  );
}
