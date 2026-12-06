"use client";

// The card Sprig speaks from, shared by the Tour and Sprig daily so both look like one character. Mo's mockup (Dec 6):
// a big Sprig that sits over the top left corner of a soft rounded card, as if it is holding the card up. The card is a
// tinted surface with a full hairline (never a one-sided stripe). Sprig sits in the transparent frame around the card,
// so placeCard (src/lib/presenter/place.ts), which measures this whole element, keeps Sprig off the target too.
//
// `seeThrough`: the card is over live progress (a running read). It fades so the bar moving behind stays visible, and
// comes back to full the moment the pointer or focus is on it, or the run ends.
import { forwardRef, type CSSProperties, type ReactNode } from "react";
import { Sprig } from "@/components/desk/Sprig";

type Props = { labelledBy: string; testId: string; style: CSSProperties; talking: boolean; stepKey: string | number; z: number; seeThrough?: boolean; children: ReactNode };

export const Presenter = forwardRef<HTMLDivElement, Props>(function Presenter({ labelledBy, testId, style, talking, stepKey, z, seeThrough = false, children }, ref) {
  return (
    <div ref={ref} role="dialog" aria-modal="false" aria-labelledby={labelledBy} data-testid={testId} data-presenter data-see-through={seeThrough ? "" : undefined}
      className={`group fixed w-[min(400px,calc(100vw-24px))] pl-5 pt-10 motion-safe:transition-opacity motion-safe:duration-300 ${seeThrough ? "opacity-30 hover:opacity-100 focus-within:opacity-100" : "opacity-100"}`}
      style={{ ...style, zIndex: z }}>
      <div className="max-h-[calc(100dvh-64px)] overflow-y-auto rounded-[24px] border-[1.5px] border-laurel/60 bg-laurel-soft py-3.5 pl-[76px] pr-4 text-ink shadow-2 [&>*:not(:first-child)]:-ml-[56px]">
        {children}
      </div>
      <Sprig size={88} mood={talking ? "talking" : "idle"} step={stepKey} className="pointer-events-none absolute left-0 top-0 drop-shadow-sm" />
    </div>
  );
});
