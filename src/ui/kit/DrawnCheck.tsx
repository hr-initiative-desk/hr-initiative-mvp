// A drawn check (from Talent Brand Studio): the stroke runs from the short arm to the long one, `delay` ms after it shows.
// Reduced motion shows it whole. Decorative: the words beside it say what happened.
export function DrawnCheck({ delay = 0, className = "size-3.5" }: { delay?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={className} fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} className="check-draw" style={delay ? { animationDelay: `${delay}ms` } : undefined} />
    </svg>
  );
}
