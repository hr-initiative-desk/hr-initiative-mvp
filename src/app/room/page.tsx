import Room from "@/components/Room";
import RoomGate from "@/components/RoomGate";
import { PageHeader } from "@/ui/kit";
import { LIVEKIT_URL, backendMode } from "@/lib/config";
import { testRelay } from "@/lib/room/link";
import { copy } from "@/ui/copy";
import { roomGuide } from "@/ui/copy/room";

export default function RoomPage() {
  // A local test build (NEXT_PUBLIC_ROOM_TEST_RELAY on localhost) skips sign-in so automated tests can put several people in one room.
  const relay = Boolean(testRelay());
  const live = relay || (backendMode && Boolean(LIVEKIT_URL));
  return (
    <>
      <PageHeader title={copy.room.title} subtitle={live ? roomGuide.purpose : roomGuide.purposeSolo} />
      {/* LiveKit needs sign-in (backend mode) and its URL; without them, or for guests, the room runs notes only, so guests can still try it. */}
      {relay ? <Room liveReady /> : live ? <RoomGate liveConfigured /> : <Room liveReady={false} />}
    </>
  );
}
