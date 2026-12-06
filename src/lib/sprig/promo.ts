// The Pop out Sprig call-out: when it shows. Pure, so the rule is tested without a browser.
// A guest or a signed-in person who has not dismissed it sees it on Today. A guest on `?demo=1` sees it again on every
// fresh session (a new tab or window), because a judge opens the demo fresh each time; dismissing it still hides it for
// the rest of that session. The same card turns into a one-line browser hint where the pop-out API is missing.
export const PROMO_KEY = "hrid-sprig-promo-dismissed";
/** Per-session companion of PROMO_KEY (sessionStorage): what a dismissal on a `?demo=1` guest session means. */
export const PROMO_SESSION_KEY = "hrid-sprig-promo-dismissed-session";
/** Set once the header button has pulsed or been used, so the attention cue plays once per browser. */
export const POP_SEEN_KEY = "hrid-sprig-pop-seen";

export type PromoInput = {
  mode: "loading" | "joining" | "guest" | "live";
  /** localStorage flag: dismissed in this browser. */
  dismissed: boolean;
  /** sessionStorage flag: dismissed in this session. */
  dismissedThisSession: boolean;
  /** The URL carries `?demo=1`. */
  demoParam: boolean;
};

export function showPromo(i: PromoInput): boolean {
  if (i.mode !== "guest" && i.mode !== "live") return false;
  if (i.dismissedThisSession) return false;
  if (i.mode === "guest" && i.demoParam) return true;
  return !i.dismissed;
}

/** The header button gets its stronger look and its 3-pulse cue until the person has opened Sprig or seen the cue once. */
export function attentionOn(mode: PromoInput["mode"], seen: boolean, demoParam: boolean): boolean {
  if (mode !== "guest" && mode !== "live") return false;
  return !seen || (mode === "guest" && demoParam);
}
