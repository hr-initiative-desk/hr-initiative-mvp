"use client";

// The Pop out Sprig call-out on Today: the first thing a guest or a new signed-in person sees. It points at the one
// feature a judge should try, and opens the same pop-out as the header button. Where the browser has no Document
// Picture-in-Picture (Safari, Firefox, phones) it shrinks to a one-line hint instead of a button that cannot work.
// Dismissing it is remembered per browser; a guest on `?demo=1` sees it again in each fresh session (src/lib/sprig/promo.ts).
import { useEffect, useState } from "react";
import { AppWindow, PictureInPicture2 } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { useDesk } from "@/components/desk/DeskProvider";
import { togglePop, usePopOpen, usePopSupported } from "@/components/desk/SprigPop";
import { Button } from "@/ui/kit";
import { HelpTip } from "@/components/shell/HelpTip";
import { PROMO_KEY, PROMO_SESSION_KEY, showPromo } from "@/lib/sprig/promo";
import { sprigPop as t } from "@/ui/copy/sprigPop";

const read = (store: () => Storage, key: string) => { try { return store().getItem(key) === "1"; } catch { return false; } };

export function SprigPromo() {
  const desk = useDesk();
  const supported = usePopSupported();
  const open = usePopOpen();
  // Storage is read after mount so the server and first client render agree (nothing shows until then).
  const [flags, setFlags] = useState<{ dismissed: boolean; session: boolean; demo: boolean } | null>(null);
  useEffect(() => {
    const next = {
      dismissed: read(() => window.localStorage, PROMO_KEY),
      session: read(() => window.sessionStorage, PROMO_SESSION_KEY),
      demo: new URLSearchParams(window.location.search).get("demo") === "1",
    };
    queueMicrotask(() => setFlags(next));
  }, []);
  if (!flags || !showPromo({ mode: desk.mode, dismissed: flags.dismissed, dismissedThisSession: flags.session, demoParam: flags.demo })) return null;
  const dismiss = () => {
    try { window.localStorage.setItem(PROMO_KEY, "1"); } catch { /* private mode: lasts for this session below */ }
    try { window.sessionStorage.setItem(PROMO_SESSION_KEY, "1"); } catch { /* nothing more to do */ }
    setFlags({ ...flags, dismissed: true, session: true });
  };
  return (
    <section data-testid="sprig-promo" aria-labelledby="sprig-promo-title" className="sprig-promo mb-5 grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 rounded-xl border border-laurel bg-laurel-soft px-[18px] py-4 sm:grid-cols-[64px_minmax(0,1fr)_auto]">
      <Sprig size={56} />
      <div className="min-w-0">
        <h2 id="sprig-promo-title" className="font-bold text-ink">{supported ? t.promo.title : t.promo.hintTitle}</h2>
        <p data-testid={supported ? "sprig-promo-body" : "sprig-promo-hint"} className="text-sm text-ink-body">{supported ? t.promo.body : t.promo.hint}</p>
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1">
        {supported ? (
          <Button variant="primary" icon={PictureInPicture2} data-testid="sprig-promo-pop" onClick={togglePop}>{open ? t.promo.open : t.promo.button}</Button>
        ) : null}
        <a href={flags.demo ? "/sprig?demo=1" : "/sprig"} data-testid="sprig-promo-app" title={t.promo.appHint} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 font-semibold text-ink no-underline transition-colors duration-150 hover:bg-stone active:bg-stone-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel"><AppWindow size={18} aria-hidden />{t.promo.app}</a>
        <HelpTip tip="sprigApp" className="self-center" />
        <Button data-testid="sprig-promo-dismiss" aria-label={t.promo.dismissLabel} onClick={dismiss}>{t.promo.dismiss}</Button>
      </div>
    </section>
  );
}
