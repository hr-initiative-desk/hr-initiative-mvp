"use client";

// Earned autonomy on Intake: the offer card, and the checked list for a quick yes. A person always clicks;
// sealed work and work about one named person never land here (src/lib/trust/ledger.ts).
import { useState } from "react";
import { CheckCheck, Sparkles } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import type { StoredProposal } from "@/lib/data/types";
import { THRESHOLD, offers, streak } from "@/lib/trust/ledger";
import { Button, FunctionChip } from "@/ui/kit";
import { shortDate } from "@/ui/format";
import { copy } from "@/ui/copy";
import { trust as t } from "@/ui/copy/trust";
import type { useTrust } from "./useTrust";

type Trust = ReturnType<typeof useTrust>;
export const areaName = (a: string) => (copy.functions as Record<string, string>)[a] ?? a;

export function TrustOffer({ tr }: { tr: Trust }) {
  const desk = useDesk();
  const area = offers(tr.ledger)[0];
  if (!area) return null;
  const name = areaName(area);
  return (
    <div role="region" aria-label={t.offerTitle(name)} className="mb-4 flex flex-wrap items-start gap-4 rounded-xl border border-line bg-laurel-soft p-4 motion-safe:animate-[land_.32s_cubic-bezier(.2,.8,.2,1)]">
      <span className="inline-flex size-14 shrink-0 items-center justify-center rounded-xl border border-line bg-raised text-laurel-ink"><Sparkles size={24} aria-hidden /></span>
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-bold text-ink">{t.offerTitle(name)}</p>
        <p className="mt-1 text-ink-body">{t.offerBody(Math.max(THRESHOLD, streak(tr.ledger[area])), name)}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" icon={CheckCheck} onClick={() => { tr.turnOn(area); desk.say({ tone: "ok", text: t.turnedOn(name) }); }}>{t.turnOn}</Button>
          <Button onClick={() => tr.decline(area)}>{t.notNow}</Button>
        </div>
      </div>
    </div>
  );
}

export function QuickYes({ tr, list, onReview }: { tr: Trust; list: StoredProposal[]; onReview: (id: string) => void }) {
  const desk = useDesk();
  const [off, setOff] = useState<Set<string>>(new Set());
  const on = Object.keys(tr.ledger).filter((a) => tr.ledger[a].on);
  if (!on.length) return null;
  const checked = list.filter((p) => !off.has(p.id));
  const busy = desk.pending.has("approve-quick");
  return (
    <section aria-labelledby="quick-yes-title" className="mb-4 rounded-xl border border-line bg-stone p-4">
      <h3 id="quick-yes-title" className="flex items-center gap-2 font-bold text-ink"><CheckCheck size={18} aria-hidden className="text-muted" />{t.quickTitle}</h3>
      {list.length ? (
        <>
          <p className="mt-1 text-sm text-muted">{t.quickNote}</p>
          <ul className="mt-3 grid gap-1.5">
            {list.map((p) => (
              <li key={p.id} data-land={p.id} data-land-name={p.data.title}>
                <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 rounded-lg border border-line bg-raised px-3 py-2 hover:bg-surface">
                  <input type="checkbox" className="mt-1 size-4 accent-[var(--laurel)]" checked={!off.has(p.id)} onChange={(e) => setOff((s) => { const n = new Set(s); if (e.target.checked) n.delete(p.id); else n.add(p.id); return n; })} />
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink">{p.data.title}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">{p.data.owner.name}, {shortDate(p.data.due.date)}<FunctionChip fn={p.data.hr_function} /></span>
                    <span className="mt-1 block text-sm text-ink-body">&ldquo;{p.data.source_quote}&rdquo;</span>
                  </span>
                </label>
                <button onClick={() => onReview(p.id)} className="mt-1 cursor-pointer text-sm font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">{t.reviewOne}</button>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <Button variant="primary" icon={CheckCheck} disabled={!checked.length || busy} onClick={async () => { if (await desk.approveMany(checked)) setOff(new Set()); }}>{t.approveChecked(checked.length)}</Button>
          </div>
        </>
      ) : null}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>{t.trustedAreas}</span>
        {on.map((a) => (
          <button key={a} onClick={() => { tr.turnOff(a); desk.say({ tone: "ok", text: t.turnedOff(areaName(a)) }); }} className="cursor-pointer rounded-lg border border-line bg-raised px-2.5 py-1 font-semibold text-ink transition-colors duration-150 hover:bg-stone-2" title={t.reviewEach(areaName(a))} aria-label={t.reviewEach(areaName(a))}>
            {areaName(a)} <span aria-hidden className="text-muted">×</span>
          </button>
        ))}
      </div>
    </section>
  );
}
