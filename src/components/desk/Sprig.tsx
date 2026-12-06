"use client";

// Sprig, the desk's helper: a little office plant in a mug, wearing a staff badge. One character for both the Tour
// (how the app works) and Sprig daily (help with today's work). Mascot idea by David Keys (Group 40), who built the
// first Sprig video tour; this is the office flavored redraw the team asked for. Drawn in SVG so it stays crisp at
// any size and its parts can move: the leaves sway, the eyes blink, the mouth moves while it talks, and it pops once
// when a new step starts. Every bit of motion is off under reduced motion (globals.css, "Sprig").
type Mood = "idle" | "talking";

/** `still` turns off the idle loops (sway, blink, bob): for small, always-on copies such as the Sprig daily switch. */
export function Sprig({ size = 56, mood = "idle", step, still = false, className = "" }: { size?: number; mood?: Mood; step?: string | number; still?: boolean; className?: string }) {
  return (
    <span aria-hidden className={`sprig inline-grid shrink-0 place-items-center ${className}`} data-mood={mood} data-still={still ? "" : undefined} style={{ width: size, height: size }}>
      {/* Keyed by step so the pop plays once per new step: motion that says "this changed". */}
      <svg key={step} viewBox="0 0 64 64" width={size} height={size} className="sprig-body overflow-visible">
        <g className="sprig-bob">
          {/* Leaves and stem, swaying from the soil line. */}
          <g className="sprig-leaves">
            <path d="M32 31 C32 25 32 21 32 16" stroke="#1f5a3a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            <path className="sprig-leaf-l" d="M31.5 22 C24 23 18.5 19 17 11.5 C24.5 11 30.5 14.5 31.5 22 Z" fill="#bfe0c3" stroke="#16181c" strokeWidth="1.6" strokeLinejoin="round" />
            <path className="sprig-leaf-r" d="M32.5 18 C35 11 41 7.5 48 8.5 C46.5 15.5 40.5 19 32.5 18 Z" fill="#cfe8cf" stroke="#16181c" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M20.5 13.5 C24.5 15.5 28 18.5 30.5 21.2 M45 10 C41 12 37 14.5 34 17" stroke="#1f5a3a" strokeWidth="1.1" strokeLinecap="round" fill="none" opacity=".8" />
          </g>
          {/* The mug: handle, body, rim with soil. */}
          <path d="M46 37 C53.5 37 53.5 48 46 48" stroke="#16181c" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M14 31 H50 V50 C50 54.5 46.5 57 42 57 H22 C17.5 57 14 54.5 14 50 Z" fill="#ecdcbc" stroke="#16181c" strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 31 H50" stroke="#16181c" strokeWidth="2" />
          <ellipse cx="32" cy="31" rx="17" ry="2.6" fill="#8a6a2a" stroke="#16181c" strokeWidth="1.6" />
          {/* Face. */}
          <g className="sprig-eyes">
            <circle cx="26" cy="40.5" r="1.9" fill="#16181c" />
            <circle cx="38" cy="40.5" r="1.9" fill="#16181c" />
          </g>
          <circle cx="22.5" cy="45" r="2" fill="#e9a99a" opacity=".55" />
          <circle cx="41.5" cy="45" r="2" fill="#e9a99a" opacity=".55" />
          <path className="sprig-smile" d="M28.5 45 C30.5 47.4 33.5 47.4 35.5 45" stroke="#16181c" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <ellipse className="sprig-mouth" cx="32" cy="46" rx="2.6" ry="1.8" fill="#5b2333" />
          {/* Lanyard and staff badge: the office part. */}
          <path d="M50 33 L54.5 44" stroke="#5b2333" strokeWidth="1.6" strokeLinecap="round" />
          <g className="sprig-badge">
            <rect x="50" y="44" width="10" height="12.5" rx="1.6" fill="#ffffff" stroke="#16181c" strokeWidth="1.4" />
            <rect x="50" y="44" width="10" height="3.2" rx="1" fill="#85620f" />
            <circle cx="55" cy="50.3" r="1.6" fill="#1f5a3a" />
            <path d="M52.3 54 H57.7" stroke="#cbc3b3" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </span>
  );
}
