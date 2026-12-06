"use client";

// Cmd+K command palette and the "?" shortcuts sheet. Commands come from the desk the viewer already reads, so a
// colleague can never find a sealed card here: `desk.items` holds only cards the viewer may read.
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, CheckCheck, Compass, Keyboard, Lock, MailCheck, Moon, NotebookPen, Sparkles, Search, Sun, UserRound, Bot, FileText, RotateCcw, Map as MapIcon, BookOpen } from "lucide-react";
import { FOLLOWUPS_EVENT } from "@/components/desk/FollowupsPanel";
import { followups as fu } from "@/ui/copy/followups";
import { openDocument } from "@/components/desk/Documents";
import { documents as dc } from "@/ui/copy/documents";
import type { LucideIcon } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { askTour } from "@/components/desk/Tour";
import { useMode } from "@/components/shell/useMode";
import { chordTarget, CHORDS, isEditable, isPaletteKey, rankCommands, type Command } from "@/lib/palette/rank";
import { palette as c } from "@/ui/copy/palette";
import { guides as gc } from "@/ui/copy/guides";
import { sitemap as sm } from "@/ui/copy/sitemap";
import { landOn } from "@/lib/land/land";

type Runnable = Command & { icon: LucideIcon; run: () => void };

const OPEN_EVENT = "hrid:palette";
/** Open the palette from any button (the rail's Search button uses this). */
export const openPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

export default function CommandPalette() {
  const desk = useDesk();
  const router = useRouter();
  const path = usePathname();
  const [mode, toggleMode] = useMode();
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const sheetRef = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();

  const show = useCallback(() => { setQuery(""); setActive(0); setOpen(true); }, []);

  const commands = useMemo<Runnable[]>(() => {
    const go = (href: string) => () => router.push(href);
    const out: Runnable[] = [];
    const waiting = desk.proposals.length;
    // Safe, reversible commands first: Enter on an empty search must never approve anything.
    out.push({ id: "do-tour", group: "do", label: c.actions.tour, keywords: ["help", "walkthrough"], icon: Compass, run: () => { if (path !== "/") router.push("/"); setTimeout(askTour, path === "/" ? 0 : 400); } });
    out.push({ id: "do-keys", group: "do", label: c.actions.shortcuts, keywords: ["keyboard", "help", "keys"], icon: Keyboard, run: () => setSheet(true) });
    if (!desk.draft.notes.trim()) out.push({ id: "do-sample", group: "do", label: c.actions.sample, hint: c.actions.sampleHint, keywords: ["notes", "meeting", "read"], icon: NotebookPen, run: () => { desk.loadSample(); router.push("/intake"); } });
    if (desk.mode === "guest") out.push({ id: "do-demo", group: "do", label: c.actions.demo, keywords: ["sample", "fill"], icon: Sparkles, run: () => { void desk.loadDemo(); } });
    // Guests reset in place (with Undo); signed-in desks reset from Settings, where an owner confirms it for everyone.
    if (desk.mode === "guest" || desk.mode === "live") out.push({ id: "do-reset-demo", group: "do", label: c.actions.resetDemo, hint: c.actions.resetDemoHint, keywords: ["start over", "fresh", "clean", "clear", "demo"], icon: RotateCcw, run: desk.mode === "guest" ? () => { void desk.reset(); } : go("/settings#demo") });
    out.push({ id: "do-mode", group: "do", label: mode === "dark" ? c.actions.light : c.actions.dark, keywords: ["theme", "dark", "light"], icon: mode === "dark" ? Sun : Moon, run: toggleMode });
    if (waiting) out.push({ id: "do-review", group: "do", label: c.actions.review(waiting), hint: c.actions.reviewHint, keywords: ["approve", "accept", "proposals", "yes"], icon: CheckCheck, run: () => { landOn({ id: "needs-yes", kind: "element" }); router.push("/intake"); } });
    // Lands on the Today follow-up queue. It only lines drafts up; nothing is approved or sent from the palette.
    if (desk.shareableItems.length) out.push({ id: "do-followups", group: "do", label: fu.palette.run, hint: fu.palette.hint, keywords: ["follow up", "nudge", "chase", "remind", "overdue", "late", "email", "overnight"], icon: MailCheck, run: () => { if (path !== "/") router.push("/#followups"); else window.dispatchEvent(new Event(FOLLOWUPS_EVENT)); } });
    // Drafts only: the studio opens with a Draft that a person fills and approves.
    if (desk.shareableItems.length) {
      out.push({ id: "do-report", group: "do", label: dc.palette.report, hint: dc.palette.reportHint, keywords: ["document", "status", "report", "weekly", "docx", "pdf"], icon: FileText, run: () => openDocument({ type: "status_report" }) });
      out.push({ id: "do-document", group: "do", label: dc.palette.doc, hint: dc.palette.docHint, keywords: ["document", "offer", "letter", "policy", "acknowledgment", "docx"], icon: FileText, run: () => { if (path !== "/") router.push("/#documents"); else document.getElementById("documents")?.scrollIntoView({ behavior: "smooth" }); } });
    }
    out.push({ id: "do-ai", group: "do", label: c.actions.aiLog, hint: c.actions.aiLogHint, keywords: ["ai", "activity", "audit", "log", "model"], icon: Bot, run: go("/settings#ai-activity-title") });
    for (const href of Object.values(CHORDS)) out.push({ id: `go-${href}`, group: "go", label: c.pages[href], hint: c.pageHint, icon: ArrowRight, run: go(href) });
    out.push({ id: "go-guides", group: "go", label: gc.palette, hint: gc.navHint, keywords: ["help", "guide", "guides", "faq", "how", "tips", "question"], icon: BookOpen, run: go("/guides") });
    out.push({ id: "go-map", group: "go", label: sm.palette, hint: sm.paletteHint, keywords: ["sitemap", "pages", "map", "everything", "where"], icon: MapIcon, run: go("/map") });
    for (const i of desk.items) {
      out.push({
        id: `item-${i.id}`, group: "item", label: i.title,
        hint: i.sealed ? c.sealedHint : c.itemHint[i.status],
        keywords: [i.ownerName ?? "", i.project ?? "", i.sourceQuote].filter(Boolean),
        icon: i.sealed ? Lock : ArrowRight,
        run: () => desk.openItem(i.id),
      });
    }
    // People by name only: no per-person counts here, so the palette never reads as a workload score.
    const names = new Set(desk.items.map((i) => i.ownerName).filter((n): n is string => !!n));
    for (const name of names) out.push({ id: `person-${name}`, group: "person", label: name, hint: c.personHint, icon: UserRound, run: go("/people") });
    return out;
  }, [desk, router, path, mode, toggleMode]);

  const results = useMemo(() => rankCommands(query, commands) as Runnable[], [query, commands]);
  const current = Math.min(active, Math.max(results.length - 1, 0));

  // Global keys: Cmd/Ctrl+K anywhere; "?" and "g" chords only when not typing.
  useEffect(() => {
    let chord = 0;
    const onKey = (e: KeyboardEvent) => {
      if (isPaletteKey(e)) { e.preventDefault(); if (open) setOpen(false); else show(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target) || open || sheet) return;
      // Another modal (the card drawer, the tour) owns the keyboard while it is open.
      if (document.querySelector('dialog[open], [aria-modal="true"]')) return;
      if (e.key === "?") { e.preventDefault(); setSheet(true); return; }
      if (e.key === "g") { chord = Date.now(); return; }
      if (chord && Date.now() - chord < 1200) {
        chord = 0;
        const to = chordTarget(e.key);
        if (to) { e.preventDefault(); router.push(to); }
      }
    };
    const onOpen = () => show();
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_EVENT, onOpen); };
  }, [open, sheet, show, router]);

  // Native <dialog> gives the focus trap, Escape and the backdrop for free.
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); input.current?.focus(); }
    if (!open && d.open) d.close();
  }, [open]);
  useEffect(() => {
    const d = sheetRef.current;
    if (!d) return;
    if (sheet && !d.open) d.showModal();
    if (!sheet && d.open) d.close();
  }, [sheet]);

  const run = (r: Runnable | undefined) => {
    if (!r) return;
    setOpen(false);
    r.run();
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return; // an IME is still composing a word
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((current + 1) % Math.max(results.length, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((current - 1 + results.length) % Math.max(results.length, 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(0); }
    else if (e.key === "End") { e.preventDefault(); setActive(Math.max(results.length - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); run(results[current]); }
  };

  useEffect(() => {
    document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, listId]);

  return (
    <>
      <dialog
        ref={dialog}
        aria-label={c.label}
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === dialog.current) setOpen(false); }}
        className="m-auto mt-[12vh] w-[min(640px,calc(100vw-24px))] rounded-xl border border-line-strong bg-raised p-0 text-ink shadow-2 backdrop:bg-[#16181C]/45"
      >
        <div className="flex items-center gap-2 border-b border-line px-3">
          <Search size={18} aria-hidden className="shrink-0 text-muted" />
          <input
            ref={input}
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={results.length ? listId : undefined}
            aria-activedescendant={results.length ? `${listId}-${current}` : undefined}
            aria-autocomplete="list"
            aria-label={c.placeholder}
            placeholder={c.placeholder}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={onInputKey}
            className="min-h-12 w-full min-w-0 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-muted focus-visible:outline-none"
          />
          <kbd className="hidden shrink-0 rounded border border-line px-1.5 text-xs text-muted sm:inline">{c.escKey}</kbd>
        </div>
        <p className="sr-only" role="status" aria-live="polite">{query ? c.count(results.length) : ""}</p>
        {results.length ? (
          <ul id={listId} role="listbox" aria-label={c.label} className="max-h-[min(60vh,440px)] overflow-y-auto p-1.5">
            {results.map((r, i) => {
              const header = i === 0 || results[i - 1].group !== r.group ? c.groups[r.group] : null;
              const Icon = r.icon;
              return (
                <li key={r.id} role="presentation">
                  {header ? <p aria-hidden className="px-2.5 pb-1 pt-2.5 text-xs font-semibold uppercase tracking-[0.06em] text-muted">{header}</p> : null}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === current}
                    onMouseMove={() => setActive(i)}
                    onClick={() => run(r)}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 ${i === current ? "bg-laurel-soft text-ink" : "text-ink-body"}`}
                  >
                    <Icon size={16} aria-hidden className={r.icon === Lock ? "shrink-0 text-porphyry" : "shrink-0 text-muted"} />
                    <span className="min-w-0 flex-1 truncate">{r.label}</span>
                    {r.hint ? <span className="hidden max-w-[45%] shrink-0 truncate text-xs text-muted sm:inline">{r.hint}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="px-4 py-6 text-sm text-muted">{c.empty}</p>
        )}
        <p className="border-t border-line px-3 py-2 text-xs text-muted">{c.hint}</p>
      </dialog>

      <dialog
        ref={sheetRef}
        aria-labelledby={`${listId}-sheet`}
        onClose={() => setSheet(false)}
        onClick={(e) => { if (e.target === sheetRef.current) setSheet(false); }}
        className="m-auto w-[min(480px,calc(100vw-24px))] rounded-xl border border-line-strong bg-raised p-5 text-ink shadow-2 backdrop:bg-[#16181C]/45"
      >
        <h2 id={`${listId}-sheet`} className="font-display text-lg font-semibold">{c.sheet.title}</h2>
        <p className="mt-1 text-sm text-muted">{c.sheet.intro}</p>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {c.sheet.rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt><kbd className="rounded border border-line-strong bg-stone px-1.5 py-0.5 font-sans text-xs">{k}</kbd></dt>
              <dd className="text-ink-body">{v}</dd>
            </div>
          ))}
        </dl>
        <form method="dialog" className="mt-5 flex justify-end">
          <button className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-line-strong px-4 text-sm font-semibold transition-colors duration-150 hover:bg-stone active:bg-stone-2">{c.close}</button>
        </form>
      </dialog>
    </>
  );
}
