"use client";

// The company name (Mo, Dec 6): every document prints it, so a blank looks like a step nobody asked for.
// CompanyPanel: Settings, owners edit and members read. CompanyAsk: a signed-in owner whose desk has no company is asked once,
// before anything else, and cannot skip it (the name is required). Members never see the ask; an owner sets it for the desk.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Building2 } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { MAX_COMPANY, companyName } from "@/lib/data/company";
import { Button, Panel, fieldClass } from "@/ui/kit";
import { company as c } from "@/ui/copy/company";

function useCompanyForm() {
  const desk = useDesk();
  const [value, setValue] = useState(desk.company);
  const [busy, setBusy] = useState(false);
  // A new name from the server (a load, or another owner) replaces what the field shows.
  const [seen, setSeen] = useState(desk.company);
  if (seen !== desk.company) { setSeen(desk.company); setValue(desk.company); }
  const clean = companyName(value);
  const save = async () => {
    if (!clean || busy) return false;
    setBusy(true);
    try { return await desk.saveCompany(clean); } finally { setBusy(false); }
  };
  return { desk, value, setValue, clean, busy, save, tooLong: value.trim().length > MAX_COMPANY };
}

export function CompanyPanel() {
  const { desk, value, setValue, clean, busy, save, tooLong } = useCompanyForm();
  const owner = desk.role === "owner";
  return (
    <Panel title={c.label} icon={Building2} id="company">
      <p className="mb-3 max-w-[60ch] text-sm text-muted">{c.hint}</p>
      {owner ? (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className="grid min-w-0 flex-1 basis-64 gap-1 text-sm font-medium text-muted">{c.label}
            <input className={fieldClass} value={value} onChange={(e) => setValue(e.target.value)} placeholder={c.placeholder} maxLength={MAX_COMPANY + 20} data-testid="company-input" autoComplete="organization" />
          </label>
          <Button type="submit" variant="primary" disabled={!clean || clean === desk.company || busy} data-testid="company-save">{c.save}</Button>
          {tooLong ? <p className="w-full text-sm text-warn">{c.tooLong}</p> : null}
        </form>
      ) : (
        <p className="text-[0.9375rem] text-ink" data-testid="company-read">{desk.company || <span className="text-muted">{c.none}</span>}<span className="mt-1 block text-xs text-muted">{c.ownerOnly}</span></p>
      )}
    </Panel>
  );
}

export function CompanyAsk() {
  const { desk, value, setValue, clean, busy, save, tooLong } = useCompanyForm();
  const box = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const need = desk.mode === "live" && desk.loaded && desk.companyKnown && desk.role === "owner" && !desk.company;
  useEffect(() => { if (need) input.current?.focus(); }, [need]);
  if (!need || typeof document === "undefined") return null;
  // Required: no close button and no Escape. Tab stays inside the box.
  const keep = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); return; }
    if (e.key !== "Tab" || !box.current) return;
    const els = [...box.current.querySelectorAll<HTMLElement>("input, button:not([disabled])")];
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  return createPortal(
    <div className="fixed inset-0 z-[90] grid place-items-center bg-ink/40 p-4" data-testid="company-ask" onKeyDown={keep}>
      <form ref={box} role="dialog" aria-modal="true" aria-labelledby="company-ask-title" aria-describedby="company-ask-body" className="grid w-full max-w-md gap-3 rounded-xl border border-line bg-surface p-5 shadow-xl"
        onSubmit={async (e) => { e.preventDefault(); setFailed(false); if (clean && !(await save())) setFailed(true); }}>
        <h2 id="company-ask-title" className="flex items-center gap-2 text-lg font-semibold text-ink"><Building2 size={20} aria-hidden className="text-laurel-ink" />{c.ask.title}</h2>
        <p id="company-ask-body" className="text-sm text-muted">{c.ask.body}</p>
        <label className="grid gap-1 text-sm font-medium text-muted">{c.label}
          <input ref={input} className={fieldClass} value={value} onChange={(e) => setValue(e.target.value)} placeholder={c.placeholder} required maxLength={MAX_COMPANY + 20} autoComplete="organization" data-testid="company-ask-input" />
        </label>
        {tooLong ? <p className="text-sm text-warn">{c.tooLong}</p> : null}
        {failed ? <p role="alert" className="text-sm text-warn">{c.ask.failed}</p> : null}
        <Button type="submit" variant="primary" disabled={!clean || busy} data-testid="company-ask-save">{c.ask.go}</Button>
      </form>
    </div>,
    document.body,
  );
}
