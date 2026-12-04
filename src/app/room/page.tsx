import AppHeader from "@/components/AppHeader";
import Room from "@/components/Room";
import { backendMode } from "@/lib/config";
import { copy } from "@/ui/copy";

export default function RoomPage() {
  return (
    <>
      <AppHeader current="room" />
      {backendMode ? (
        <Room />
      ) : (
        <main id="main" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
          <p className="rounded-xl border border-dashed border-line bg-stone p-4 text-sm text-muted">{copy.room.notConfigured}</p>
        </main>
      )}
    </>
  );
}
