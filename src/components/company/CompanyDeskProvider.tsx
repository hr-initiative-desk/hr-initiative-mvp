"use client";

// SaaS company accounts (F1 part 2), on when NEXT_PUBLIC_COMPANIES=1. A signed-in person works in their own company's desks
// (convex/accounts.ts) instead of the shared demo desk. Someone with no company sets one up first; someone with an invite
// link (?join=acc_...) joins that company. Guests still get the browser demo, with no sign-in wall.
// The server checks every call: this file only picks which company and desk to show.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useUser } from "@clerk/nextjs";
import { useConvexAuth } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { convexClient } from "@/components/ConvexClerk";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { DeskCore, type AccountInvite, type AccountRole, type DeskCompany, type LiveSource, type McpCall, type McpToken, type MyNameResult, type Notice } from "@/components/desk/DeskProvider";
import { companies as cc } from "@/ui/copy/companies";
import CompanyOnboarding from "./CompanyOnboarding";
import NoDesk from "./NoDesk";

type Account = DeskCompany["accounts"][number];
type Desk = DeskCompany["desks"][number];
type State =
  | { status: "loading" }
  | { status: "none" }
  | { status: "failed" }
  | { status: "ready"; accounts: Account[]; accountId: string; desks: Desk[]; deskId: string | null };

const JOIN_KEY = "hrid-company-invite";
const JOIN_TOKEN = /^acc_[A-Za-z0-9_-]{43}$/;
const ACCOUNT_KEY = "hrid-account";
const deskKey = (accountId: string) => `hrid-desk-${accountId}`;

/** Move ?join=... out of the address bar into this tab's session storage, so it survives the sign-in round trip. */
function stashJoin() {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const t = url.searchParams.get("join");
  if (!t) return;
  url.searchParams.delete("join");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  if (JOIN_TOKEN.test(t)) { try { sessionStorage.setItem(JOIN_KEY, t); } catch { /* private mode */ } }
}
function takeJoin(): string | null {
  try { const t = sessionStorage.getItem(JOIN_KEY); sessionStorage.removeItem(JOIN_KEY); return t && JOIN_TOKEN.test(t) ? t : null; } catch { return null; }
}
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
function remember(accountId: string, deskId?: string | null) {
  write(ACCOUNT_KEY, accountId);
  if (deskId) write(deskKey(accountId), deskId);
}

export default function CompanyDeskProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user } = useUser();
  const [state, setState] = useState<State>({ status: "loading" });
  const [notice, setNotice] = useState<Notice>(null);
  const [chosenName, setChosenName] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const joinRef = useRef<Promise<void> | null>(null);
  useEffect(() => { stashJoin(); }, []);
  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || "";

  const transport = useMemo<Transport | null>(() => convexClient ? {
    query: (_a, fn, args) => convexClient!.query(makeFunctionReference<"query">(fn), args),
    mutation: (_a, fn, args) => convexClient!.mutation(makeFunctionReference<"mutation">(fn), args),
  } : null, []);

  useEffect(() => {
    if (!isAuthenticated || !transport) return;
    let alive = true;
    // An invite link is accepted once per page load, before the company list is read, so the new company shows up.
    if (!joinRef.current) {
      const token = takeJoin();
      joinRef.current = token
        ? transport.mutation("", "accounts:acceptAccountInvite", { token })
          .then((r) => {
            const x = r as { accountId: string; deskId: string; role: AccountRole };
            remember(x.accountId, x.deskId);
            setNotice({ tone: "ok", text: cc.join.joined(cc.page.roles[x.role].toLowerCase()) });
          })
          .catch(() => setNotice({ tone: "warn", text: cc.join.failed }))
        : Promise.resolve();
    }
    void joinRef.current.then(async () => {
      const accounts = (await transport.query("", "accounts:myAccounts", {})) as Account[];
      if (!alive) return;
      if (!accounts.length) { setState({ status: "none" }); return; }
      const acc = accounts.find((a) => a.id === read(ACCOUNT_KEY)) ?? accounts[0];
      const desks = (await transport.query("", "accounts:accountDesks", { accountId: acc.id })) as Desk[];
      const desk = desks.find((d) => d.id === read(deskKey(acc.id))) ?? desks[0] ?? null;
      const mine = (await transport.query("", "desk:myName", {}).catch(() => null)) as { name: string; chosen: boolean } | null;
      if (!alive) return;
      if (mine?.chosen) setChosenName(mine.name);
      setState({ status: "ready", accounts, accountId: acc.id, desks, deskId: desk?.id ?? null });
    }).catch(() => { if (alive) setState({ status: "failed" }); });
    return () => { alive = false; };
  }, [isAuthenticated, transport, tick]);

  const createAccount = useCallback(async (accountName: string, deskName: string, region: "us" | "eu") => {
    if (!transport) return;
    const r = (await transport.mutation("", "accounts:createAccount", { name: accountName, deskName, region })) as { accountId: string; desk: { id: string } };
    remember(r.accountId, r.desk.id);
    reload();
  }, [transport, reload]);

  const ready = state.status === "ready" ? state : null;
  const workspaceId = ready?.deskId ?? null;

  const live = useMemo<LiveSource | null>(() => {
    if (!transport || !ready || !workspaceId || !user || !isAuthenticated) return null;
    const acc = ready.accounts.find((a) => a.id === ready.accountId)!;
    const company: DeskCompany = {
      accountId: acc.id,
      accountName: acc.name,
      role: acc.role,
      accounts: ready.accounts,
      desks: ready.desks,
      switchDesk: (deskId) => { remember(acc.id, deskId); setState({ ...ready, deskId }); },
      switchAccount: (accountId) => { write(ACCOUNT_KEY, accountId); setState({ status: "loading" }); reload(); },
      createDesk: async (deskName) => {
        const d = (await transport.mutation("", "accounts:createDesk", { accountId: acc.id, name: deskName })) as { id: string };
        remember(acc.id, d.id);
        reload();
      },
      createAccount: (n, d, region) => createAccount(n, d, region),
      people: () => transport.query("", "accounts:accountPeople", { accountId: acc.id }) as Promise<{ userId: string; name: string; role: AccountRole }[]>,
      invites: () => transport.query("", "accounts:listAccountInvites", { accountId: acc.id }) as Promise<AccountInvite[]>,
      createInvite: async (deskId, role) => {
        const r = (await transport.mutation("", "accounts:createAccountInvite", { accountId: acc.id, deskId, role })) as { token: string };
        return `${window.location.origin}/?join=${r.token}`;
      },
      revokeInvite: async (inviteId) => { await transport.mutation("", "accounts:revokeAccountInvite", { inviteId }); },
    };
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
      // The demo desk's admin, team invites and Monday briefs work on the shared demo desk only, so they stay off here.
      company,
    };
  }, [transport, ready, workspaceId, user, name, chosenName, isAuthenticated, reload, createAccount]);

  if (isAuthenticated && state.status === "none") return <CompanyOnboarding onCreate={createAccount} notice={notice} />;
  if (isAuthenticated && state.status === "failed") return <NoDesk accountName={cc.switcher.failedTitle} text={cc.switcher.failed} />;
  if (isAuthenticated && ready && !ready.deskId) return <NoDesk accountName={ready.accounts.find((a) => a.id === ready.accountId)?.name ?? ""} />;
  const joining = isLoading || (isAuthenticated && state.status === "loading") || (isAuthenticated && ready !== null && !live);
  return <DeskCore key={live?.workspaceId ?? (joining ? "joining" : "guest")} live={live} joining={joining} startNotice={notice}>{children}</DeskCore>;
}
