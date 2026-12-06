"use client";

// The streak plant on the right edge of Today. Mo's own vine art grows out of the soil of a pot he can change.
// Leaves carry a status (dark: day cleared, light: yes before due, tan: follow up sent, white dashed: quiet day).
// Hover or tap a leaf and its meaning shows under the plant. The garden tag skips ahead so the team can see
// every stage, including a dry week. This is a sample streak: no real streak is counted yet, and it says so.
// It reads nothing from the desk, so it can never hint at sealed work.
import { useState, useSyncExternalStore } from "react";
import { Sprig } from "@/components/desk/Sprig";
import { sprigTop } from "@/ui/copy/sprigTop";

const p = sprigTop.plant;
type Kind = "clear" | "early" | "follow" | "quiet";
type Leaf = [x: number, y: number, kind: Kind];
type Stage = { src: string; w: number; h: number; base: number; days: number; leaves: Leaf[]; flower?: [number, number]; dry?: boolean; line: string };

const S = 0.4; // art is drawn large; the rail shows it at 40%
const STAGES: Stage[] = [
  { src: "/sprig/plant/sprig-vine-stage-1.png", w: 180, h: 692, base: 59, days: 3, line: p.lines.sprout,
    leaves: [[104, 603, "clear"], [112, 406, "follow"], [54, 250, "early"]] },
  { src: "/sprig/plant/sprig-vine-stage-2.png", w: 223, h: 1201, base: 107, days: 6, line: p.lines.growing,
    leaves: [[140, 1073, "clear"], [144, 823, "early"], [51, 650, "quiet"], [126, 481, "clear"], [79, 283, "follow"], [147, 157, "early"]] },
  { src: "/sprig/plant/sprig-vine-stage-3.png", w: 275, h: 1542, base: 108, days: 14, line: p.lines.bloom, flower: [103, 273],
    leaves: [[151, 1399, "clear"], [189, 1204, "follow"], [61, 1094, "early"], [187, 1019, "clear"], [53, 924, "quiet"], [198, 831, "follow"],
      [170, 691, "early"], [76, 642, "clear"], [207, 504, "quiet"], [57, 390, "follow"], [208, 301, "clear"], [133, 133, "early"]] },
  { src: "/sprig/plant/sprig-vine-stage-2.png", w: 223, h: 1201, base: 107, days: 6, line: p.lines.dry, dry: true,
    leaves: [[140, 1073, "follow"], [51, 650, "quiet"], [79, 283, "follow"]] },
];
const POTS = [1, 2, 3, 4].map((n) => `/sprig/plant/sprig-pot-${n}.png`);
const SOIL = [96, 86, 95, 87]; // px from the rail floor to each pot's soil line
const SWATCH: Record<Kind, string> = { clear: "bg-[#2f6b47]", early: "bg-[#c5ddcb]", follow: "bg-[#e0c696]", quiet: "border border-dashed border-muted bg-raised" };
const POT_KEY = "hrid.plant.pot";
// The chosen pot is remembered on this browser only.
const potListeners = new Set<() => void>();
const readPot = () => { const n = Number(window.localStorage.getItem(POT_KEY)); return n >= 0 && n < POTS.length ? n : 0; };
const savePot = (n: number) => { window.localStorage.setItem(POT_KEY, String(n)); potListeners.forEach((l) => l()); };
const subscribePot = (l: () => void) => { potListeners.add(l); return () => { potListeners.delete(l); }; };

export function PlantRail() {
  const [stage, setStage] = useState(2);
  const pot = useSyncExternalStore(subscribePot, readPot, () => 0);
  const [leaf, setLeaf] = useState<{ day: number; kind: Kind | "flower" } | null>(null);
  const [talk, setTalk] = useState(false);
  const st = STAGES[stage];
  const nowLabel = st.dry ? p.tag.dry : p.tag.day(st.days);
  const say = () => { setTalk(true); window.setTimeout(() => setTalk(false), 1400); };

  return (
    <aside aria-label={p.leafTitle} className="flex flex-col items-center gap-3 rounded-xl px-2 pb-3 pt-1" data-testid="plant-rail">
      <div className="text-center">
        <p className="font-display text-lg font-bold text-ink">{st.dry ? p.dryTitle : p.title(st.days)}</p>
        <p className="mx-auto max-w-[24ch] text-xs text-muted">{p.sample}</p>
      </div>

      <div className="relative w-[176px] shrink-0" style={{ height: Math.round(st.h * S) + SOIL[pot] + 8 }}>
        <button type="button" aria-label={p.potLabel(pot + 1)} title={p.potHint}
          onClick={() => savePot((pot + 1) % POTS.length)}
          className="absolute bottom-0 left-1/2 w-[104px] -translate-x-1/2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={POTS[pot]} alt="" className="block w-full" draggable={false} />
        </button>

        <div className="plant-sway pointer-events-none absolute origin-bottom" style={{ left: 88 - st.base * S, bottom: SOIL[pot], width: st.w * S, height: st.h * S }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={st.src} alt={p.alt(nowLabel)} draggable={false} className="block h-full w-full"
            style={st.dry ? { filter: "sepia(.85) saturate(.55) brightness(1.03)" } : undefined} />
          {st.leaves.map(([x, y, kind], i) => (
            <button key={`${stage}-${i}`} type="button" aria-label={p.leafLabel(i + 1, p.leaves[kind].name)}
              onMouseEnter={() => setLeaf({ day: i + 1, kind })} onFocus={() => setLeaf({ day: i + 1, kind })} onClick={() => setLeaf({ day: i + 1, kind })}
              className="pointer-events-auto absolute size-10 rounded-full focus-visible:outline-2 focus-visible:outline-laurel-ink"
              style={{ left: x * S - 20, top: y * S - 20 }} />
          ))}
          {st.flower ? (
            <button type="button" aria-label={p.leafLabel(st.days, p.leaves.flower.name)}
              onMouseEnter={() => setLeaf({ day: st.days, kind: "flower" })} onFocus={() => setLeaf({ day: st.days, kind: "flower" })} onClick={() => setLeaf({ day: st.days, kind: "flower" })}
              className="pointer-events-auto absolute size-10 rounded-full focus-visible:outline-2 focus-visible:outline-laurel-ink"
              style={{ left: st.flower[0] * S - 20, top: st.flower[1] * S - 20 }} />
          ) : null}
        </div>

        {/* The pot's front lip, drawn again over the vine so the stem sits in the soil. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={POTS[pot]} alt="" aria-hidden draggable={false} className="pointer-events-none absolute bottom-0 left-1/2 w-[104px] -translate-x-1/2"
          style={{ clipPath: "inset(13% 0 0 0)" }} />

        <button type="button" data-testid="plant-skip"
          onClick={() => { setStage((stage + 1) % STAGES.length); setLeaf(null); say(); }}
          className="absolute bottom-6 right-0 flex -rotate-6 flex-col items-start rounded-[4px_10px_10px_4px] border border-[#b79a5a] bg-[#f4e7c4] px-2 py-1 text-left text-[11px] font-semibold leading-tight text-[#5a4413] shadow-1 hover:rotate-0 focus-visible:outline-2 focus-visible:outline-laurel-ink motion-safe:transition-transform">
          <span>{nowLabel}</span>{" "}
          <span className="font-normal">{p.tag.skip}<span className="sr-only"> {p.tag.skipHint}</span></span>
        </button>
      </div>

      <div className="flex w-full items-start gap-2 rounded-lg border border-line bg-raised p-2.5" aria-live="polite" data-testid="plant-say">
        <Sprig size={36} mood={talk ? "talking" : "idle"} className="shrink-0" />
        <p className="text-sm text-ink-body">{leaf ? `${p.leafLabel(leaf.day, p.leaves[leaf.kind].name)}. ${p.leaves[leaf.kind].why}` : st.line}</p>
      </div>

      <ul className="grid w-full gap-1 text-xs text-muted">
        {(Object.keys(p.key) as Kind[]).map((k) => (
          <li key={k} className="flex items-center gap-2"><span aria-hidden className={`inline-block h-2.5 w-4 rounded-full ${SWATCH[k]}`} />{p.key[k]}</li>
        ))}
        <li className="mt-1">{p.leafHint}</li>
      </ul>
    </aside>
  );
}
