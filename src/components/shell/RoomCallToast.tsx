"use client";

// "Join the room": the newest live room invite for this person, on whatever page they are on. It stays until they press Join or
// Later (an invite is not a passing notice). A sample invite says it is a sample. The same invites show in Sprig's pop-out window.
import { useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, X } from "lucide-react";
import { dismissCall, getCalls, getServerCalls, subscribeCalls, type RoomCall } from "@/lib/room/calls";
import { roomInvite as t } from "@/ui/copy/roomInvite";

export const useRoomCalls = () => useSyncExternalStore(subscribeCalls, getCalls, getServerCalls);

export const whenText = (c: RoomCall) =>
  c.startsAt && c.startsAt > Date.now() + 60_000 ? t.incomingAt(new Date(c.startsAt).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })) : t.incomingNow;

export default function RoomCallToast() {
  const calls = useRoomCalls();
  const router = useRouter();
  const path = usePathname();
  const c = calls[0];
  if (!c) return null;
  const join = () => { dismissCall(c.id); if (path !== "/room") router.push("/room"); };
  return (
    <div role="region" aria-label={t.incoming(c.from)} data-testid="room-call" data-sample={c.sample ? "1" : undefined}
      className="fixed bottom-20 right-3 z-[80] w-[min(360px,calc(100vw-24px))] rounded-xl border border-rail-line bg-rail p-3.5 text-sm text-on-rail shadow-2 motion-safe:animate-[fadein_300ms_ease-out] lg:bottom-auto lg:top-16">
      <div className="flex items-start gap-2.5">
        <Bell size={18} aria-hidden className="mt-0.5 shrink-0 text-[#D9B45E]" />
        <div className="min-w-0 flex-1" role="status" aria-live="polite">
          <p className="font-semibold">{t.incoming(c.from)}</p>
          <p className="mt-0.5 text-on-rail-muted">{whenText(c)}{c.sample ? ` ${t.sampleTag}.` : ""}</p>
        </div>
        <button onClick={() => dismissCall(c.id)} aria-label={t.dismissLabel} className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-on-rail-muted hover:bg-rail-hover hover:text-on-rail"><X size={16} aria-hidden /></button>
      </div>
      <div className="mt-2.5 flex gap-2 pl-7">
        <button onClick={join} data-testid="room-call-join" className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-[#D9B45E] px-3 font-semibold text-[#D9B45E] transition-colors duration-150 hover:bg-rail-hover active:bg-rail-sel">{t.join}</button>
        <button onClick={() => dismissCall(c.id)} className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-[#3A3D44] px-3 text-on-rail-muted transition-colors duration-150 hover:bg-rail-hover hover:text-on-rail">{t.later}</button>
      </div>
    </div>
  );
}
