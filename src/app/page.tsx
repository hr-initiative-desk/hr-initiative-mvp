import ThemeToggle from "@/components/ThemeToggle";
import { copy } from "@/ui/copy";

function Region({
  id,
  title,
  empty,
  children,
}: {
  id: string;
  title: string;
  empty: string;
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="min-w-0 rounded-lg border border-line bg-raised p-4"
    >
      <h2 id={id} className="font-display text-lg font-semibold text-ink">
        {title}
      </h2>
      {children ?? (
        <p className="mt-3 rounded-md border border-dashed border-line bg-stone p-4 text-sm text-muted">
          {empty}
        </p>
      )}
    </section>
  );
}

function Lane({ name, sealed = false }: { name: string; sealed?: boolean }) {
  return (
    <div
      className={
        sealed
          ? "min-w-0 rounded-md border border-porphyry bg-porphyry-soft p-3"
          : "min-w-0 rounded-md border border-line bg-stone p-3"
      }
    >
      <h3
        className={
          sealed
            ? "text-sm font-semibold text-porphyry"
            : "text-sm font-semibold text-ink"
        }
      >
        {name}
      </h3>
      {sealed ? (
        <p className="mt-1 text-xs text-muted">{copy.lanes.sealedNote}</p>
      ) : null}
      <div className="mt-3 h-16 rounded border border-dashed border-line" />
    </div>
  );
}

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
      <main
        id="main"
        className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 gap-4 px-4 py-6 sm:px-6 lg:grid-cols-3"
      >
        <Region
          id="region-paste"
          title={copy.regions.paste.title}
          empty={copy.regions.paste.empty}
        />
        <Region
          id="region-review"
          title={copy.regions.review.title}
          empty={copy.regions.review.empty}
        />
        <Region
          id="region-board"
          title={copy.regions.board.title}
          empty={copy.regions.board.empty}
        >
          <div className="mt-3 grid grid-cols-1 gap-3">
            <Lane name={copy.lanes.open} />
            <Lane name={copy.lanes.inProgress} />
            <Lane name={copy.lanes.done} />
            <Lane name={copy.lanes.sealed} sealed />
          </div>
        </Region>
      </main>
    </>
  );
}
