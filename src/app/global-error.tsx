"use client";

// Last line of defense when the root layout itself fails. It replaces the whole document, so it carries its own
// html, body and styles.
import "./globals.css";
import { errors } from "@/ui/copy/errors";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center bg-surface p-6 text-ink">
        <main role="alert" className="max-w-[560px] rounded-xl border border-line bg-raised p-6 shadow-1">
          <h1 className="text-2xl font-bold">{errors.fatal.title}</h1>
          <p className="mt-2 text-muted">{errors.fatal.body}</p>
          <button onClick={reset} className="mt-5 inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-ink bg-ink px-4 font-semibold text-surface hover:bg-laurel-ink">{errors.fatal.retry}</button>
        </main>
      </body>
    </html>
  );
}
