"use client";

// Sprig, the desk's helper: a manila folder with a sprout on its tab, a pencil and a paperclip (option C, Mo's pick,
// Dec 5). One character for both the Tour (how the app works) and Sprig daily (help with today's work). Mascot idea by
// David Keys (Group 40), who built the first Sprig video tour. Drawn in SVG so it stays crisp at any size and its parts
// can move: the leaves sway, the eyes blink, the paperclip swings, the mouth moves while it talks, and it pops once when
// a new step starts. Every bit of motion is off under reduced motion (globals.css, "Sprig").
type Mood = "idle" | "talking";

/** `still` turns off the idle loops (sway, blink, bob): for small, always-on copies such as the Sprig daily switch. */
/** `laugh` swaps the face for closed-eye smile arcs and an open mouth (the pop-out window's click, 0.9 s). */
export function Sprig({ size = 56, mood = "idle", step, still = false, laugh = false, className = "" }: { size?: number; mood?: Mood; step?: string | number; still?: boolean; laugh?: boolean; className?: string }) {
  return (
    <span aria-hidden className={`sprig inline-grid shrink-0 place-items-center ${className}`} data-mood={mood} data-still={still ? "" : undefined} data-laugh={laugh ? "" : undefined} style={{ width: size, height: size }}>
      {/* Keyed by step so the pop plays once per new step: motion that says "this changed". */}
      <svg key={step} viewBox="0 0 64 64" width={size} height={size} className="sprig-body overflow-visible">
        <g className="sprig-bob">
          {/* Pencil, tucked behind the left edge. */}
          <g transform="rotate(-8 9 38)">
            <rect x="6.5" y="28" width="5" height="20" rx="1" fill="#b9822a" stroke="#16181c" strokeWidth="1.4" />
            <path d="M6.5 28 L9 21.5 L11.5 28 Z" fill="#ecdcbc" stroke="#16181c" strokeWidth="1.4" strokeLinejoin="round" />
            <path d="M8.2 23.6 L9 21.5 L9.8 23.6 Z" fill="#16181c" />
            <rect x="6.5" y="48" width="5" height="3.2" fill="#cbc3b3" stroke="#16181c" strokeWidth="1.2" />
            <rect x="6.5" y="51.2" width="5" height="2.8" rx="1" fill="#5b2333" stroke="#16181c" strokeWidth="1.2" />
          </g>
          {/* Back of the folder and the paper inside. */}
          <path d="M22 21 H51 C53 21 54.5 22.5 54.5 24.5 V53.5 C54.5 55.5 53 57 51 57 H22 Z" fill="#d9bf8c" stroke="#16181c" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="24" y="18.5" width="22" height="12" rx="1" fill="#ffffff" stroke="#16181c" strokeWidth="1.3" />
          {/* Sprout growing from the tab. */}
          <g className="sprig-leaves">
            <path d="M20 23 C20 19 20 16 20 12.5" stroke="#1f5a3a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <path className="sprig-leaf-l" d="M19.6 16.5 C14 17 10 14 9 8.5 C14.5 8.2 18.8 11 19.6 16.5 Z" fill="#bfe0c3" stroke="#16181c" strokeWidth="1.5" strokeLinejoin="round" />
            <path className="sprig-leaf-r" d="M20.4 14 C21.5 8.5 26 5.5 31.5 6 C30.5 11.5 26 14.5 20.4 14 Z" fill="#cfe8cf" stroke="#16181c" strokeWidth="1.5" strokeLinejoin="round" />
          </g>
          {/* Front of the folder with its tab. */}
          <path d="M11 26 C11 24 12.5 22.5 14.5 22.5 H25.5 C27 22.5 28 23.3 28.7 24.6 L30.2 27.5 H47.5 C49.5 27.5 51 29 51 31 V54 C51 56 49.5 57.5 47.5 57.5 H14.5 C12.5 57.5 11 56 11 54 Z" fill="#e8d2a3" stroke="#16181c" strokeWidth="2" strokeLinejoin="round" />
          {/* Face. */}
          <g className="sprig-calm-face">
            <g className="sprig-eyes">
              <circle cx="25.5" cy="40" r="1.9" fill="#16181c" />
              <circle cx="36.5" cy="40" r="1.9" fill="#16181c" />
            </g>
          </g>
          <g className="sprig-laugh-face">
            <path d="M23.6 40.6 L25.5 38.6 L27.4 40.6" stroke="#16181c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M34.6 40.6 L36.5 38.6 L38.4 40.6" stroke="#16181c" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M27 43.6 H35 C35 47.6 27 47.6 27 43.6 Z" fill="#5b2333" stroke="#16181c" strokeWidth="1.4" strokeLinejoin="round" />
          </g>
          <circle cx="21.5" cy="44.5" r="2" fill="#e9a99a" opacity=".55" />
          <circle cx="40.5" cy="44.5" r="2" fill="#e9a99a" opacity=".55" />
          <path className="sprig-smile" d="M27.5 44.5 C29.5 47 32.5 47 34.5 44.5" stroke="#16181c" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <ellipse className="sprig-mouth" cx="31" cy="45.5" rx="2.6" ry="1.8" fill="#5b2333" />
          {/* Paperclip on the front edge: the part that swings. */}
          <g className="sprig-badge">
            <path d="M51 20 V33.5 C51 35.3 54 35.3 54 33.5 V17.5 C54 14.5 49 14.5 49 17.5 V31.5" stroke="#5b2333" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          </g>
        </g>
      </svg>
    </span>
  );
}
