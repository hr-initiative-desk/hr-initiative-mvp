import Room from "@/components/Room";
import RoomGate from "@/components/RoomGate";
import { PageHeader } from "@/ui/kit";
import { LIVEKIT_URL, backendMode } from "@/lib/config";
import { copy } from "@/ui/copy";

export default function RoomPage() {
  return (
    <>
      <PageHeader title={copy.room.title} subtitle={backendMode && LIVEKIT_URL ? copy.room.intro : copy.room.introSolo} />
      {/* LiveKit needs sign-in (backend mode) and its URL; without them, or for guests, the room runs notes only, so guests can still try it. */}
      {backendMode && LIVEKIT_URL ? <RoomGate liveConfigured /> : <Room liveReady={false} />}
    </>
  );
}
