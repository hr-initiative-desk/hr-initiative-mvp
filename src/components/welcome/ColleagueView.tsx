"use client";

// "View as a colleague" in miniature: a made up board where one switch shows what a colleague would see. The sealed
// row fades and folds away and the count rolls from 1 to 0. The count is also said in words for screen readers.
import { useState } from "react";
import { Lock } from "lucide-react";
import { welcome as w } from "@/ui/copy/welcome";

const c = w.colleague;

export function ColleagueView() {
  const [asColleague, setAsColleague] = useState(false);
  const n = asColleague ? 0 : 1;
  return (
    <div className={`grid items-center gap-8 md:grid-cols-2 ${asColleague ? "wl-col" : ""}`} data-testid="welcome-colleague">
      <div>
        <button type="button" role="switch" aria-checked={asColleague} className="wl-tog" onClick={() => setAsColleague((v) => !v)}><i aria-hidden />{c.toggle}</button>
        <p className="mt-4 flex items-end gap-3">
          <span className="wl-odo" aria-hidden><span>1</span><span>0</span></span>
          <span className="pb-1.5 text-lg font-semibold text-ink" aria-hidden>{c.rows(n)}</span>
          <span className="sr-only" aria-live="polite" data-testid="welcome-sealed-count">{c.said(n)}</span>
        </p>
        <p className="mt-2 text-sm text-muted">{c.note}</p>
      </div>
      <ul className="wl-tb list-none p-4">
        {c.board.map((row) => {
          const sealed = "sealed" in row && row.sealed;
          return (
            <li key={row.title} className={`wl-row ${sealed ? "wl-row-sealed" : ""}`} aria-hidden={sealed && asColleague ? true : undefined} data-sealed={sealed ? "" : undefined}>
              {sealed ? <Lock size={16} aria-hidden /> : null}{row.title}<small>{row.meta}</small>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
