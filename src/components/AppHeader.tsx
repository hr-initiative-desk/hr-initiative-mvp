import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import AuthControls from "@/components/AuthControls";
import { backendMode } from "@/lib/config";
import { copy } from "@/ui/copy";

export default function AppHeader({ current }: { current: "desk" | "room" }) {
  const link = (href: string, key: "desk" | "room") => (
    <Link
      href={href}
      aria-current={current === key ? "page" : undefined}
      className={`rounded-md border px-3 py-1.5 text-sm ${current === key ? "border-laurel bg-laurel-soft text-ink" : "border-transparent text-muted hover:text-ink"}`}
    >
      {copy.nav[key]}
    </Link>
  );
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2 focus:text-ink">
        {copy.skipToContent}
      </a>
      <header className="border-b border-line bg-raised">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold tracking-wide text-ink sm:text-2xl">{copy.appName}</h1>
            <p className="text-sm text-muted">{copy.tagline}</p>
          </div>
          <div className="flex items-center gap-2">
            <nav aria-label={copy.nav.label} className="flex gap-1">
              {link("/", "desk")}
              {link("/room", "room")}
            </nav>
            <span className={`rounded-[2px] border px-1.5 py-0.5 text-xs ${backendMode ? "border-laurel text-laurel" : "border-line text-muted"}`}>
              {backendMode ? copy.auth.liveBadge : copy.auth.demoBadge}
            </span>
            <ThemeToggle />
            {backendMode ? <AuthControls /> : null}
          </div>
        </div>
      </header>
    </>
  );
}
