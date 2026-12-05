"use client";

// A person's avatar chip: their sign-in picture when we have it, otherwise their initials on a soft area tint.
// The tint is decoration (stable per name); the name is always written beside it.
import { initials, tintOf } from "@/lib/people/profiles";

const TINTS = ["bg-w-ta text-w-ta-ink", "bg-w-on text-w-on-ink", "bg-w-tr text-w-tr-ink", "bg-w-py text-w-py-ink", "bg-w-pd text-w-pd-ink", "bg-w-er text-w-er-ink", "bg-w-ex text-w-ex-ink", "bg-w-ops text-w-ops-ink", "bg-w-off text-w-off-ink"];

export default function Avatar({ name, image, size = 32 }: { name: string; image?: string | null; size?: number }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (image) {
    // A plain img: Clerk serves the picture; nothing here needs Next's optimizer.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" aria-hidden width={size} height={size} style={style} className="shrink-0 rounded-full border border-line object-cover" referrerPolicy="no-referrer" />;
  }
  return (
    <span aria-hidden style={style} className={`inline-grid shrink-0 place-items-center rounded-full border border-line font-semibold leading-none tracking-wide ${TINTS[tintOf(name)]}`}>
      {initials(name)}
    </span>
  );
}
