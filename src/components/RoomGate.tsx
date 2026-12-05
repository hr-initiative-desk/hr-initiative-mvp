"use client";

// Live audio needs a signed-in person (their sign-in names every line), so guests only see the notes-only room.
import { useAuth } from "@clerk/nextjs";
import Room from "@/components/Room";

export default function RoomGate({ liveConfigured }: { liveConfigured: boolean }) {
  const { isSignedIn } = useAuth();
  return <Room liveReady={liveConfigured && Boolean(isSignedIn)} />;
}
