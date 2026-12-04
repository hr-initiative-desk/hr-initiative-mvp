import AppHeader from "@/components/AppHeader";
import Room from "@/components/Room";
import { LIVEKIT_URL, backendMode } from "@/lib/config";

export default function RoomPage() {
  return (
    <>
      <AppHeader current="room" />
      {/* LiveKit needs sign-in (backend mode) and its URL; without them the room runs notes only, so guests can still try it. */}
      <Room liveReady={backendMode && Boolean(LIVEKIT_URL)} />
    </>
  );
}
