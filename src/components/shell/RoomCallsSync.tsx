"use client";

// Real live room invites for a signed-in person: watches room:mine on Convex and feeds the tab's invite store, so the toast, the
// Sprig pop-out and the Sprig desktop app (which loads /sprig/desktop, signed in through the same Clerk session) all show them.
// Join or Later answers the invite on the server. Guests never reach Convex; their invites are samples.
import { useEffect } from "react";
import { makeFunctionReference } from "convex/server";
import { convexClient } from "@/components/ConvexClerk";
import { useDesk } from "@/components/desk/DeskProvider";
import { putCalls, setAnswerer, type RoomCall } from "@/lib/room/calls";

type Row = { id: string; from: string; at: number; startsAt: number | null };
const mine = makeFunctionReference<"query", Record<string, never>, Row[]>("room:mine");
const answer = makeFunctionReference<"mutation", { id: string }, null>("room:answer");

export default function RoomCallsSync() {
  const live = useDesk().mode === "live";
  useEffect(() => {
    if (!live || !convexClient) return;
    const cx = convexClient;
    const take = (rows: Row[] | undefined) => putCalls((rows ?? []).map((r): RoomCall => ({ id: r.id, from: r.from, at: r.at, startsAt: r.startsAt })), "server");
    const watch = cx.watchQuery(mine, {});
    const off = watch.onUpdate(() => { try { take(watch.localQueryResult()); } catch { /* a failed read keeps what is shown */ } });
    try { take(watch.localQueryResult()); } catch { /* not loaded yet */ }
    // A scheduled invite becomes due with no data change, so read again every minute.
    const tick = setInterval(() => { void cx.query(mine, {}).then(take).catch(() => {}); }, 60_000);
    setAnswerer((id) => { void cx.mutation(answer, { id }).catch(() => {}); });
    return () => { off(); clearInterval(tick); setAnswerer(null); putCalls([], "server"); };
  }, [live]);
  return null;
}
