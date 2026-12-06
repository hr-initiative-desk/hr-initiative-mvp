import type { Metadata } from "next";
import Room from "@/components/Room";
import RoomGate from "@/components/RoomGate";
import RoomWalkthrough from "@/components/RoomWalkthrough";
import { PageHeader } from "@/ui/kit";
import { LIVEKIT_URL, backendMode } from "@/lib/config";
import { testRelay } from "@/lib/room/link";
import { copy } from "@/ui/copy";
import { roomGuide } from "@/ui/copy/room";

export const metadata: Metadata = { title: copy.meta.titles.room };

export default function RoomPage() {
  // A local test build (NEXT_PUBLIC_ROOM_TEST_RELAY on localhost) skips sign-in so automated tests can put several people in one room.
  // Never on Vercel, even if the variable were set there by mistake.
  const relay = process.env.VERCEL ? null : testRelay();
  const live = Boolean(relay) || (backendMode && Boolean(LIVEKIT_URL));
  return (
    <>
      <PageHeader title={copy.room.title} subtitle={live ? roomGuide.purpose : roomGuide.purposeSolo} />
      {/* LiveKit needs sign-in (backend mode) and its URL; without them, or for guests, the room runs notes only, so guests can still try it. */}
      {/* Mo (Dec 6): a play button with a two-screen walkthrough, so people who cannot sign in twice still see the room with two people. */}
      <div className="grid gap-5">
        <RoomWalkthrough />
        {relay ? <Room liveReady relay={relay} /> : live ? <RoomGate liveConfigured /> : <Room liveReady={false} />}
      </div>
    </>
  );
}
