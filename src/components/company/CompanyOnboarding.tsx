"use client";

// First screen for a signed-in person with no company (F1 part 2): name the company and its first desk, pick where the data
// is kept. The server (accounts:createAccount) cleans the names and enforces the limits; this form only collects them.
import { useState } from "react";
import { Building2 } from "lucide-react";
import AuthControls from "@/components/AuthControls";
import { Button, fieldClass } from "@/ui/kit";
import { errorCode } from "@/lib/data/convex";
import { copy } from "@/ui/copy";
import { companies as cc } from "@/ui/copy/companies";
import type { Notice } from "@/components/desk/DeskProvider";

export default function CompanyOnboarding({ onCreate, notice }: { onCreate: (name: string, desk: string, region: "us" | "eu") => Promise<void>; notice?: Notice }) {
  const c = cc.onboarding;
  const [name, setName] = useState("");
  const [desk, setDesk] = useState<string>(c.deskDefault);
  const [region, setRegion] = useState<"us" | "eu">("us");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = name.trim().length > 0 && desk.trim().length > 0;
  const submit = async () => {
    if (!ok || busy) return;
    setBusy(true);
    setError(null);
    try { await onCreate(name, desk, region); } catch (e) { setError(errorCode(e) === "RateLimited" ? c.limit : c.failed); setBusy(false); }
  };
  return (
    <div className="min-h-dvh bg-surface">
      <header className="flex items-center justify-between bg-rail px-5 py-3">
        <p className="font-display text-lg font-bold text-[#D9B45E]">{copy.appName}</p>
        <AuthControls />
      </header>
      <main id="main" className="mx-auto grid w-full max-w-lg gap-5 px-5 py-10">
        <div className="grid gap-2">
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-ink"><Building2 size={26} aria-hidden className="text-laurel-ink" />{c.title}</h1>
          <p className="text-[0.9375rem] text-muted">{c.body}</p>
        </div>
        {notice ? <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${notice.tone === "ok" ? "border-line text-ink" : "border-warn text-warn"}`}>{notice.text}</p> : null}
        <form className="grid gap-4 rounded-xl border border-line bg-raised p-5" data-testid="company-onboarding" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <label className="grid gap-1 text-sm font-medium text-muted">{c.company}
            <input className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={c.companyPlaceholder} maxLength={80} required autoComplete="organization" autoFocus data-testid="onboarding-company" />
          </label>
          <label className="grid gap-1 text-sm font-medium text-muted">{c.desk}
            <input className={fieldClass} value={desk} onChange={(e) => setDesk(e.target.value)} maxLength={80} required data-testid="onboarding-desk" />
            <span className="text-xs font-normal">{c.deskHint}</span>
          </label>
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium text-muted">{c.region}</legend>
            <div className="flex flex-wrap gap-4">
              {(["us", "eu"] as const).map((r) => (
                <label key={r} className="flex min-h-10 cursor-pointer items-center gap-2 text-[0.9375rem] text-ink">
                  <input type="radio" name="region" value={r} checked={region === r} onChange={() => setRegion(r)} data-testid={`onboarding-region-${r}`} />{c.regions[r]}
                </label>
              ))}
            </div>
            <span className="text-xs text-muted">{c.regionHint}</span>
          </fieldset>
          {error ? <p role="alert" className="text-sm text-warn">{error}</p> : null}
          <Button type="submit" variant="primary" disabled={!ok || busy} data-testid="onboarding-create">{busy ? c.creating : c.create}</Button>
        </form>
        <p className="text-sm text-muted">{c.invited}</p>
      </main>
    </div>
  );
}
