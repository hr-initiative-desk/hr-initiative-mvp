"use client";

// The card Sprig speaks from, shared by the Tour and Sprig daily so both look like one character. A tinted surface
// with a full hairline (never a white box on a white page, never a one-sided stripe), Sprig beside the words, and a
// narrow width so the page behind stays readable. Where it sits is decided by placeCard (src/lib/presenter/place.ts),
// which keeps it off the thing it points at.
import { forwardRef, type CSSProperties, type ReactNode } from "react";
import { Sprig } from "@/components/desk/Sprig";

type Props = { labelledBy: string; testId: string; style: CSSProperties; talking: boolean; stepKey: string | number; z: number; children: ReactNode };

export const Presenter = forwardRef<HTMLDivElement, Props>(function Presenter({ labelledBy, testId, style, talking, stepKey, z, children }, ref) {
  return (
    <div ref={ref} role="dialog" aria-modal="false" aria-labelledby={labelledBy} data-testid={testId} data-presenter
      className="fixed max-h-[calc(100dvh-24px)] w-[min(372px,calc(100vw-24px))] overflow-y-auto rounded-xl border border-laurel/45 bg-laurel-soft p-3.5 text-ink shadow-2"
      style={{ ...style, zIndex: z }}>
      <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-3">
        <Sprig size={52} mood={talking ? "talking" : "idle"} step={stepKey} className="mt-0.5" />
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
});
