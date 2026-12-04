import Room from "@/components/Room";
import { PageHeader } from "@/ui/kit";
import { LIVEKIT_URL, backendMode } from "@/lib/config";
import { copy } from "@/ui/copy";

export default function RoomPage() {
  return (
    <>
      <PageHeader title={copy.room.title} subtitle={copy.room.intro} />
      {/* LiveKit needs sign-in (backend mode) and its URL; without them the room runs notes only, so guests can still try it. */}
      <Room liveReady={backendMode && Boolean(LIVEKIT_URL)} />
    </>
  );
}
