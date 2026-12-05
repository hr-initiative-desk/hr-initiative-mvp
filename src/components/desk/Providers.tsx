"use client";

// Picks the desk source: signed-in users get the shared Convex desk, everyone else the guest demo.
// Judges and visitors never meet a sign-in wall; sign-in is offered, not required.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useUser } from "@clerk/nextjs";
import { useConvexAuth } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { convexClient } from "@/components/ConvexClerk";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { backendMode } from "@/lib/config";
import { DeskCore, type DeskInfo, type DeskPerson, type LiveSource, type McpCall, type McpToken, type Notice } from "./DeskProvider";
import { copy } from "@/ui/copy";

function LiveDeskProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user } = useUser();
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // Shown by the new desk after an owner reset (the desk remounts, so the old one cannot say it).
  const [resetNotice, setResetNotice] = useState<Notice>(null);
  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || "";

  const transport = useMemo<Transport | null>(() => convexClient ? {
    query: (_a, fn, args) => convexClient!.query(makeFunctionReference<"query">(fn), args),
    mutation: (_a, fn, args) => convexClient!.mutation(makeFunctionReference<"mutation">(fn), args),
  } : null, []);

  useEffect(() => {
    if (!isAuthenticated || !transport) return;
    let alive = true;
    transport.mutation("", "desk:joinDemo", name ? { name } : {})
      .then((ws) => { if (alive) setWorkspaceId((ws as { id: string }).id); })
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
      me: { id: user.id, name: name || user.id, image: user.hasImage ? user.imageUrl : null },
      workspaceId,
      listMembers: () => transport.query("", "desk:listMembers", { workspaceId }) as Promise<{ userId: string; name: string }[]>,
      myInvites: () => transport.query("", "desk:myInvites", {}) as Promise<{ itemId: string; from: string }[]>,
      connect: {
        tokens: () => transport.query("", "mcp:myTokens", { workspaceId }) as Promise<McpToken[]>,
        create: async (label, scope, token) => ((await transport.mutation("", "mcp:createToken", { workspaceId, label, scope, token })) as { id: string }).id,
        revoke: async (tokenId) => { await transport.mutation("", "mcp:revokeToken", { tokenId }); },
        calls: () => transport.query("", "mcp:myCalls", { workspaceId }) as Promise<McpCall[]>,
      },
      admin: {
        currentDesk: () => transport.query("", "demo:currentDesk", {}) as Promise<DeskInfo | null>,
        people: () => transport.query("", "admin:deskPeople", {}) as Promise<DeskPerson[]>,
        setRole: async (userId, role) => { await transport.mutation("", "admin:setRole", { userId, role }); },
        rename: async (n) => ((await transport.mutation("", "admin:renameDesk", { name: n })) as { name: string }).name,
        reset: async () => {
          const r = (await transport.mutation("", "demo:resetDesk", { expected: workspaceId })) as { workspaceId: string };
          setResetNotice({ tone: "ok", text: copy.settings.freshDone });
          setWorkspaceId(r.workspaceId);
        },
      },
    };
  }, [transport, workspaceId, user, name, isAuthenticated]);

  const joining = isLoading || (isAuthenticated && !failed && !live);
  return <DeskCore key={live?.workspaceId ?? (joining ? "joining" : "guest")} live={failed ? null : live} joining={joining} startNotice={resetNotice}>{children}</DeskCore>;
}

export default function DeskProvider({ children }: { children: ReactNode }) {
  if (backendMode) return <LiveDeskProvider>{children}</LiveDeskProvider>;
  return <DeskCore live={null}>{children}</DeskCore>;
}
