"use client";

// Picks the desk source: signed-in users get the shared Convex desk, everyone else the guest demo.
// Judges and visitors never meet a sign-in wall; sign-in is offered, not required.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useUser } from "@clerk/nextjs";
import { useConvexAuth } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { convexClient } from "@/components/ConvexClerk";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { backendMode, companiesMode } from "@/lib/config";
import CompanyDeskProvider from "@/components/company/CompanyDeskProvider";
import { DeskCore, markDemoNext, type MyNameResult, type BriefMailSetup, type BriefSlackSetup, type DeskInfo, type DeskPerson, type LiveSource, type McpCall, type McpToken, type Notice } from "./DeskProvider";
import { copy } from "@/ui/copy";
import { invites as inviteCopy } from "@/ui/copy/invites";
import { errorCode } from "@/lib/data/convex";
import { liveInvites } from "@/lib/team/client";
import { TOKEN, type InviteView } from "@/lib/team/invite";
import { INVITE_KEY, clearRedeem, joinRedirect } from "@/lib/team/joinFlow";

/** Move ?invite=... out of the address bar into this tab's session storage (so it survives sign-up) and hand it over once.
 *  Any page opened from an invite link (old links pointed at "/") goes to /join first, ticket or not, so nobody is left on the
 *  guest desk pressing Sign in with an email that has no account yet (Dec 6: "Couldn't find your account"). */
function stashInviteToken() {
  if (typeof window === "undefined") return;
  const to = joinRedirect(window.location.href);
  if (to) { window.location.replace(to); return; }
  const url = new URL(window.location.href);
  const t = url.searchParams.get("invite");
  if (!t) return;
  url.searchParams.delete("invite");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  if (TOKEN.test(t)) { try { sessionStorage.setItem(INVITE_KEY, t); } catch { /* private mode: the email match still works */ } }
}
function takeInviteToken(): string | null {
  try { const t = sessionStorage.getItem(INVITE_KEY); sessionStorage.removeItem(INVITE_KEY); clearRedeem(sessionStorage); return t && TOKEN.test(t) ? t : null; } catch { return null; }
}

function LiveDeskProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user } = useUser();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // R24: the name this person chose in Settings, which wins over the sign-in provider's name everywhere in the app.
  const [chosenName, setChosenName] = useState<string | null>(null);
  // Shown by the new desk after an owner reset (the desk remounts, so the old one cannot say it).
  const [resetNotice, setResetNotice] = useState<Notice>(null);
  useEffect(() => { stashInviteToken(); }, []);
  const acceptRef = useRef<Promise<void> | null>(null);
  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || "";

  const transport = useMemo<Transport | null>(() => convexClient ? {
    query: (_a, fn, args) => convexClient!.query(makeFunctionReference<"query">(fn), args),
    mutation: (_a, fn, args) => convexClient!.mutation(makeFunctionReference<"mutation">(fn), args),
  } : null, []);

  useEffect(() => {
    if (!isAuthenticated || !transport) return;
    let alive = true;
    // An invite link (?invite=...) is accepted first, so the person lands with the role the owner picked. The token was
    // moved to this tab's session storage on load, so it survives the sign-in round trip and never stays in the address bar.
    // Accepted once per page load: if this effect runs again (the name arrives late), it waits on the same accept.
    if (!acceptRef.current) {
      const token = takeInviteToken();
      acceptRef.current = token
        ? transport.mutation("", "team:acceptInvite", { token })
          .then((r) => { const role = (r as { role?: string }).role === "owner" ? inviteCopy.ownerWord : inviteCopy.memberWord; setResetNotice({ tone: "ok", text: inviteCopy.accepted(role) }); })
          .catch((e) => { setResetNotice({ tone: "warn", text: errorCode(e) === "AccessDenied" ? inviteCopy.acceptWrongEmail : inviteCopy.acceptFailed }); })
        : Promise.resolve();
    }
    void acceptRef.current.then(() => transport.mutation("", "desk:joinDemo", name ? { name } : {}))
      .then(async (ws) => {
        const mine = (await transport.query("", "desk:myName", {}).catch(() => null)) as { name: string; chosen: boolean } | null;
        if (!alive) return;
        if (mine?.chosen) setChosenName(mine.name);
        setWorkspaceId((ws as { id: string }).id);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [isAuthenticated, transport, name]);

  // When an owner resets the demo desk (convex/demo.ts D2), everyone's desk follows the new one within 15 seconds.
  useEffect(() => {
    if (!isAuthenticated || !transport || !workspaceId) return;
    const timer = setInterval(() => {
      transport.query("", "demo:currentDesk", {})
        .then((d) => { const id = (d as { workspaceId?: string } | null)?.workspaceId; if (id && id !== workspaceId) setWorkspaceId(id); })
        .catch(() => { /* keep the current desk */ });
    }, 15000);
    return () => clearInterval(timer);
  }, [isAuthenticated, transport, workspaceId]);

  const live = useMemo<LiveSource | null>(() => {
    if (!transport || !workspaceId || !user || !isAuthenticated) return null;
    return {
      repo: createConvexRepo(transport),
      me: { id: user.id, name: chosenName || name || user.id, image: user.hasImage ? user.imageUrl : null },
      setMyName: async (n) => {
        const r = (await transport.mutation("", "desk:setMyName", { workspaceId, name: n })) as MyNameResult;
        setChosenName(r.name);
        return r;
      },
      undoMyName: async (r) => {
        const out = (await transport.mutation("", "desk:undoMyName", { workspaceId, current: r.name, previous: r.previous, previousChosen: r.previousChosen, linked: r.linked })) as { name: string };
        // A name that was not chosen goes back to following the sign-in provider.
        setChosenName(r.previousChosen ? out.name : null);
        return out;
      },
      workspaceId,
      listMembers: () => transport.query("", "desk:listMembers", { workspaceId }) as Promise<{ userId: string; name: string }[]>,
      myInvites: () => transport.query("", "desk:myInvites", {}) as Promise<{ itemId: string; from: string }[]>,
      connect: {
        tokens: () => transport.query("", "mcp:myTokens", { workspaceId }) as Promise<McpToken[]>,
        create: async (label, scope, token) => ((await transport.mutation("", "mcp:createToken", { workspaceId, label, scope, token })) as { id: string }).id,
        revoke: async (tokenId) => { await transport.mutation("", "mcp:revokeToken", { tokenId }); },
        calls: () => transport.query("", "mcp:myCalls", { workspaceId }) as Promise<McpCall[]>,
      },
      briefMail: {
        get: () => transport.query("", "briefMail:mySetup", {}) as Promise<BriefMailSetup>,
        save: async (email, tz, offsetMinutes) => { await transport.mutation("", "briefMail:save", { email, tz, offsetMinutes }); },
        turnOff: async () => { await transport.mutation("", "briefMail:turnOff", {}); },
        sendNow: () => convexClient!.action(makeFunctionReference<"action">("briefMail:sendNow"), {}) as Promise<{ status: "sent" | "dry_run" | "failed"; cards: number }>,
      },
      briefSlack: {
        get: () => transport.query("", "briefSlack:mySlack", {}) as Promise<BriefSlackSetup>,
        save: async (webhook, label, tz, offsetMinutes) => { await transport.mutation("", "briefSlack:save", { webhook, label, tz, offsetMinutes }); },
        turnOff: async () => { await transport.mutation("", "briefSlack:turnOff", {}); },
        postNow: () => convexClient!.action(makeFunctionReference<"action">("briefSlack:postNow"), {}) as Promise<{ status: "sent" | "failed"; cards: number }>,
      },
      admin: {
        currentDesk: () => transport.query("", "demo:currentDesk", {}) as Promise<DeskInfo | null>,
        people: () => transport.query("", "admin:deskPeople", {}) as Promise<DeskPerson[]>,
        setRole: async (userId, role) => { await transport.mutation("", "admin:setRole", { userId, role }); },
        rename: async (n) => ((await transport.mutation("", "admin:renameDesk", { name: n })) as { name: string }).name,
        reset: async () => {
          const r = (await transport.mutation("", "demo:resetDesk", { expected: workspaceId })) as { workspaceId: string };
          // The owner who pressed Reset loads the light demo onto the fresh desk (owners write the demo team and goal dates).
          markDemoNext();
          setResetNotice({ tone: "ok", text: copy.settings.freshDone });
          setWorkspaceId(r.workspaceId);
        },
        invites: liveInvites(() => transport.query("", "team:listInvites", {}) as Promise<InviteView[]>),
      },
    };
  }, [transport, workspaceId, user, name, chosenName, isAuthenticated]);

  const joining = isLoading || (isAuthenticated && !failed && !live);
  return <DeskCore key={live?.workspaceId ?? (joining ? "joining" : "guest")} live={failed ? null : live} joining={joining} startNotice={resetNotice}>{children}</DeskCore>;
}

export default function DeskProvider({ children }: { children: ReactNode }) {
  // SaaS company accounts (F1 part 2) replace the shared demo desk only when NEXT_PUBLIC_COMPANIES=1.
  if (companiesMode) return <CompanyDeskProvider>{children}</CompanyDeskProvider>;
  if (backendMode) return <LiveDeskProvider>{children}</LiveDeskProvider>;
  return <DeskCore live={null}>{children}</DeskCore>;
}
