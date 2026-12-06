"use client";

// Sprig's own pointing hand, drawn in the same style as Sprig (manila fill, dark ink outline, a sage cuff), so the
// pointer reads as Sprig reaching out, not a system cursor. The fingertip sits at 36% across and 8% down, which is
// where the guide aims it. It hovers gently while it waits and presses on a tap; both stop under reduced motion.
export function SprigHand({ size = 56 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className="sprig-hand overflow-visible">
      <g stroke="#16181c" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
        {/* Folded fingers, behind the palm so their tops show as knuckles. */}
        <rect x="27" y="24" width="9" height="13" rx="4.5" fill="#ecdcbc" />
        <rect x="34.5" y="26" width="9" height="12" rx="4.5" fill="#ecdcbc" />
        <rect x="41.5" y="29" width="8" height="11" rx="4" fill="#ecdcbc" />
        {/* The pointing finger. */}
        <rect x="18" y="3" width="10" height="34" rx="5" fill="#ecdcbc" />
        <path d="M20.5 9 q2.5 -1.4 5 0" fill="none" strokeWidth="1.4" />
        {/* Palm and thumb. */}
        <path d="M17 30 h31 a4 4 0 0 1 4 4 v8 a12 12 0 0 1 -12 12 h-12 a11 11 0 0 1 -11 -11 z" fill="#ecdcbc" />
        <path d="M17 36 q-7 -1 -8 5 q0 4 6 5 l4 0" fill="#ecdcbc" />
        {/* A sage cuff, like Sprig's leaves. */}
        <rect x="21" y="52" width="25" height="9" rx="3" fill="#bfe0c3" />
      </g>
      <path d="M22.5 14 v6" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
    </svg>
  );
}
