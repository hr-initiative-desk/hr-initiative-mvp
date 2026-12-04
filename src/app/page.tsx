import ThemeToggle from "@/components/ThemeToggle";
import Desk from "@/components/Desk";
import { copy } from "@/ui/copy";

export default function Home() {
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-md focus:bg-raised focus:px-3 focus:py-2 focus:text-ink"
      >
        {copy.skipToContent}
      </a>
      <header className="border-b border-line bg-raised">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold tracking-wide text-ink sm:text-2xl">
              {copy.appName}
            </h1>
            <p className="text-sm text-muted">{copy.tagline}</p>
          </div>
          <ThemeToggle />
        </div>
      </header>
      <Desk />
    </>
  );
}
