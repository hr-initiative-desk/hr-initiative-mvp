"use client";

// Real live room invites for a signed-in person: watches room:mine on Convex and feeds the tab's invite store, so the toast and
// the Sprig pop-out show them, and the Sprig desktop app does too once the person has signed in inside it (its window keeps its
// own sign-in). Which invites show is decided here, against the clock, every minute: a cached Convex query does not re-run as
// time passes. Join or Later answers the invite on the server. Guests never reach Convex; their invites are samples.
import { useEffect } from "react";
import { makeFunctionReference } from "convex/server";
import { convexClient } from "@/components/ConvexClerk";
import { useDesk } from "@/components/desk/DeskProvider";
import { putCalls, setAnswerer, showing, type RoomCall } from "@/lib/room/calls";

type Row = { id: string; from: string; at: number; startsAt: number | null };
const mine = makeFunctionReference<"query", Record<string, never>, Row[]>("room:mine");
const answer = makeFunctionReference<"mutation", { id: string }, null>("room:answer");
const hello = makeFunctionReference<"mutation", Record<string, never>, null>("room:hello");

export default function RoomCallsSync() {
  const desk = useDesk();
  const live = desk.mode === "live";
  const me = desk.actor.id;
  useEffect(() => {
    if (!live || !convexClient) return;
    const cx = convexClient;
    // Where this person gets room invite emails: their verified sign-in email (convex/room.ts R6).
    void cx.mutation(hello, {}).catch(() => {});
    let last: Row[] = [];
    const show = () => { const now = Date.now(); putCalls(last.map((r): RoomCall => ({ id: r.id, from: r.from, at: r.at, startsAt: r.startsAt })).filter((c) => showing(c, now)), "server"); };
    const take = () => { try { const rows = watch.localQueryResult(); if (rows) { last = rows; show(); } } catch { /* a failed read keeps what is shown */ } };
    const watch = cx.watchQuery(mine, {});
    const off = watch.onUpdate(take);
    take();
    const tick = setInterval(show, 60_000);
    setAnswerer((id) => cx.mutation(answer, { id }).then(() => true, () => false));
    return () => { off(); clearInterval(tick); setAnswerer(null); putCalls([], "server"); };
  }, [live, me]);
  return null;
}
