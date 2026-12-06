"use client";

// Sprig as her own app (/sprig). Two frames around the same SprigFace as the pop-out window:
//   app      a browser tab or the installed app (Chrome or Edge "Install Sprig"): paper, and a small toolbar with
//            Float on top (Document Picture-in-Picture), Install Sprig, the desktop app and the desk.
//   desktop  the Sprig desktop app's window (desktop/sprig-app, Tauri): see-through, frameless, always on top. The window
//            grows for the menu with its bottom right corner pinned, a press and drag on Sprig moves it, and links open in
//            the person's own browser. Only window calls are allowed to this page (desktop/sprig-app/src-tauri/capabilities).
// Counts only, as everywhere Sprig shows: SprigFace never reads a card or proposal title.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppWindow, Download, ExternalLink, MonitorDown, PictureInPicture2 } from "lucide-react";
import { SprigFace, togglePop, usePopOpen, usePopSupported } from "@/components/desk/SprigPop";
import { Button } from "@/ui/kit";
import { APP_WINDOW, DESKTOP_RELEASE, MENU, SIGN_IN, anchorBottomRight, keepOnScreen, sizeFor, type Size } from "@/lib/sprig/shell";
import { sprigPop as t } from "@/ui/copy/sprigPop";

/* ---------- The desktop app's window (Tauri 2, withGlobalTauri) ---------- */
type Dpi = { PhysicalSize: new (w: number, h: number) => unknown; PhysicalPosition: new (x: number, y: number) => unknown };
type TWin = {
  scaleFactor(): Promise<number>;
  outerPosition(): Promise<{ x: number; y: number }>;
  outerSize(): Promise<{ width: number; height: number }>;
  setSize(s: unknown): Promise<void>;
  setPosition(p: unknown): Promise<void>;
  startDragging(): Promise<void>;
  close(): Promise<void>;
};
type Monitor = { position: { x: number; y: number }; size: { width: number; height: number } };
type Tauri = { window?: { getCurrentWindow(): TWin; currentMonitor?(): Promise<Monitor | null> }; dpi?: Dpi; opener?: { openUrl(u: string): Promise<void> } };
const tauri = (): Tauri | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { __TAURI__?: Tauri }).__TAURI__);
const tWin = () => tauri()?.window?.getCurrentWindow();

async function fitDesktop(open: boolean | Size) {
  const w = tWin(); const dpi = tauri()?.dpi;
  if (!w || !dpi) return;
  try {
    const sf = await w.scaleFactor();
    const want = typeof open === "boolean" ? sizeFor(open) : open;
    const to = { width: Math.round(want.width * sf), height: Math.round(want.height * sf) };
    const [pos, from, mon] = await Promise.all([w.outerPosition(), w.outerSize(), Promise.resolve().then(() => tauri()?.window?.currentMonitor?.() ?? null).catch(() => null)]);
    const pinned = anchorBottomRight(pos, from, to);
    const at = mon ? keepOnScreen(pinned, to, { ...mon.position, ...mon.size }) : pinned;
    await w.setPosition(new dpi.PhysicalPosition(at.x, at.y));
    await w.setSize(new dpi.PhysicalSize(to.width, to.height));
  } catch { /* the window stays as it is; the menu scrolls */ }
}

function openOutside(url: string) {
  const o = tauri()?.opener;
  if (o) void o.openUrl(url).catch(() => window.open(url, "_blank", "noopener"));
  else window.open(url, "_blank", "noopener");
}

/** A press and a move of more than 4 px on Sprig hands the drag to the system, so a plain press still opens her menu. */
function grab(e: React.PointerEvent) {
  if (e.button !== 0) return;
  const w = tWin();
  if (!w) return;
  const x0 = e.clientX, y0 = e.clientY;
  const move = (m: PointerEvent) => { if (Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) > 4) { done(); void w.startDragging(); } };
  const done = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", done); };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", done);
}

/* ---------- Installing the web app (Chrome and Edge) ---------- */
type InstallPrompt = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const standalone = () => typeof window !== "undefined" && ["standalone", "window-controls-overlay", "minimal-ui"].some((m) => window.matchMedia?.(`(display-mode: ${m})`).matches);

const noop = () => () => {};
export default function SprigApp({ desktop }: { desktop: boolean }) {
  // Client only: her quiet setting and the install state live in this browser, so there is nothing useful to server render.
  const client = useSyncExternalStore(noop, () => true, () => false);
  if (!client) return null;
  if (desktop) return <SprigFace host="desktop" onClose={() => { const w = tWin(); if (w) void w.close(); else window.close(); }} onMenu={(o) => void fitDesktop(o)} openLink={openOutside} onGrab={grab} onSignIn={() => void fitDesktop(SIGN_IN)} />;
  return <AppFrame />;
}

function AppFrame() {
  const popSupported = usePopSupported();
  const floating = usePopOpen();
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [menu, setMenu] = useState(false);
  const [deskHref, setDeskHref] = useState("/");
  const sized = useRef(false);

  useEffect(() => {
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    const isApp = standalone();
    const demo = new URLSearchParams(window.location.search).get("demo") === "1";
    queueMicrotask(() => { setInstalled(isApp); setDeskHref(demo ? "/?demo=1" : "/"); });
    // The installed app opens as a small window, like a desk buddy, not a full browser window.
    if (isApp && !sized.current) { sized.current = true; try { window.resizeTo(APP_WINDOW.width, APP_WINDOW.height); } catch { /* the browser decides */ } }
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const install = async () => {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice.catch(() => ({ outcome: "dismissed" as const }));
    if (outcome === "accepted") setInstalled(true);
    setPrompt(null);
  };
  // In the installed window, grow for the menu the same way the pop-out does.
  const onMenu = (open: boolean) => {
    setMenu(open);
    if (!standalone()) return;
    try {
      const to = open ? { width: Math.max(APP_WINDOW.width, MENU.width), height: MENU.height + 40 } : APP_WINDOW;
      const at = anchorBottomRight({ x: window.screenX, y: window.screenY }, { width: window.outerWidth, height: window.outerHeight }, to);
      window.moveTo(at.x, at.y); window.resizeTo(to.width, to.height);
    } catch { /* the browser decides */ }
  };

  return (
    <main data-testid="sprig-app" className="relative h-dvh overflow-hidden bg-surface">
      <h1 className="sr-only">{t.app.title}</h1>
      {/* The installed window's title bar area (window controls overlay) is a drag handle. */}
      <div aria-hidden className="absolute inset-x-0 top-0 [-webkit-app-region:drag] [app-region:drag]" style={{ height: "env(titlebar-area-height, 0px)" }} />
      {!menu ? (
        <nav aria-label={t.app.toolbarLabel} data-testid="sprig-app-toolbar" className="absolute inset-x-3 z-30 flex flex-wrap gap-1.5" style={{ top: "calc(env(titlebar-area-height, 0px) + 12px)" }}>
          {popSupported ? (
            <Button size="sm" variant="primary" icon={PictureInPicture2} data-testid="sprig-app-float" title={t.app.floatHint} onClick={togglePop}>{floating ? t.app.bringBack : t.app.float}</Button>
          ) : null}
          {prompt && !installed ? <Button size="sm" icon={Download} data-testid="sprig-app-install" title={t.app.installHint} onClick={() => void install()}>{t.app.install}</Button> : null}
          <a href={DESKTOP_RELEASE} target="_blank" rel="noopener" data-testid="sprig-app-desktop" title={t.app.desktopHint} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-sm font-semibold text-ink no-underline hover:bg-stone active:bg-stone-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel"><MonitorDown size={16} aria-hidden />{t.app.desktop}</a>
          <a href={deskHref} target={installed ? "_blank" : undefined} rel="noopener" data-testid="sprig-app-desk" title={t.app.deskHint} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-2.5 text-sm font-semibold text-ink no-underline hover:bg-stone active:bg-stone-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel">{installed ? <ExternalLink size={16} aria-hidden /> : <AppWindow size={16} aria-hidden />}{t.app.desk}</a>
          {installed ? <p data-testid="sprig-app-installed" className="basis-full text-xs text-muted">{t.app.installed}</p> : null}
        </nav>
      ) : null}
      {floating ? (
        <p role="status" data-testid="sprig-app-floating" className="absolute inset-x-3 bottom-6 rounded-xl border border-laurel bg-laurel-soft px-3.5 py-3 text-sm font-semibold text-ink">{t.app.floating}</p>
      ) : (
        <SprigFace host="app" onClose={() => { if (standalone()) window.close(); else window.location.href = deskHref; }} onMenu={onMenu} />
      )}
    </main>
  );
}
