"use client";

// Where an invite lands. The step logic is in src/lib/team/joinFlow.ts (unit tested); this file only draws it.
// 1. The emailed link: Clerk sends the person here with ?__clerk_ticket=... and the prebuilt <SignUp /> reads it (email filled in,
//    works under invite-only sign-up).
// 2. A copied or WhatsApp link (/join?invite=..., no ticket): we ask /api/team/invites/redeem for a fresh ticket for the invited
//    email and open it, which comes straight back here as case 1. An email that already has an account gets sign-in, filled in.
// 3. An expired, revoked or replaced link says so and still offers sign-in.
// The desk's own ?invite= token is accepted after sign-in by the desk provider (Providers.tsx).
import { useEffect, useState } from "react";
import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { makeFunctionReference } from "convex/server";
import { UserPlus } from "lucide-react";
import { backendMode } from "@/lib/config";
import { convexClient } from "@/components/ConvexClerk";
import { PageHeader, Panel } from "@/ui/kit";
import { invites as c } from "@/ui/copy/invites";
import { joinStep, markRedeem, peekInviteToken, readRedeem, triedRedeem } from "@/lib/team/joinFlow";

type View =
  | { kind: "loading" }
  | { kind: "sign_up" }
  | { kind: "sign_in"; email?: string; note?: string; tone?: "info" | "warn" };

const store = () => { try { return window.sessionStorage; } catch { return null; } };

async function redeem(token: string): Promise<View | null> {
  try {
    const r = await fetch("/api/team/invites/redeem", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    const a = readRedeem(await r.json().catch(() => null));
    if (!a) return { kind: "sign_in", note: c.joinRedeemFailed, tone: "warn" };
    if (a.next === "go") { window.location.assign(a.url); return null; }
    if (a.next === "sign_in") return { kind: "sign_in", email: a.email, note: c.joinHaveAccount(a.email), tone: "info" };
    if (a.next === "email_only") return { kind: "sign_in", email: a.email, note: c.joinEmailOnly(a.email), tone: "warn" };
    return { kind: "sign_in", note: c.joinClosed, tone: "warn" };
  } catch {
    return { kind: "sign_in", note: c.joinRedeemFailed, tone: "warn" };
  }
}

function ClerkJoin() {
  const { isLoaded, isSignedIn } = useAuth();
  const [view, setView] = useState<View>({ kind: "loading" });
  const [who, setWho] = useState<{ name: string; email: string } | null>(null);

  // Wait for the sign-in state: a signed-in person goes home (the desk provider accepts the invite), and never fetches a ticket.
  const ready = isLoaded && !isSignedIn;
  useEffect(() => {
    if (!ready) return;
    const href = window.location.href;
    const q = new URL(href).searchParams;
    const token = peekInviteToken(href, store());
    // Who the invite is for, so the page can say which email to use (and that Google or GitHub must use the same one).
    if (token && convexClient) {
      void convexClient.query(makeFunctionReference<"query">("team:inviteForLink"), { token })
        .then((r) => { const v = r as { open: boolean; email?: string; name?: string }; if (v.open && v.email) setWho({ name: v.name ?? "", email: v.email }); })
        .catch(() => undefined);
    }
    const step = joinStep({ signedIn: false, ticket: q.has("__clerk_ticket"), status: q.get("__clerk_status"), token: Boolean(token), tried: token ? triedRedeem(token, store()) : false });
    let alive = true;
    queueMicrotask(() => {
      if (!alive) return;
      if (step.kind === "sign_up") setView({ kind: "sign_up" });
      else if (step.kind === "sign_in") setView({ kind: "sign_in", note: token ? undefined : c.joinNoInvite, tone: "info" });
      else if (step.kind === "stuck") setView({ kind: "sign_in", note: c.joinRedeemFailed, tone: "warn" });
      else if (step.kind === "redeem" && token) {
        markRedeem(token, store());
        void redeem(token).then((v) => { if (alive && v) setView(v); });
      }
    });
    return () => { alive = false; };
  }, [ready]);
  useEffect(() => { if (isLoaded && isSignedIn) window.location.replace("/"); }, [isLoaded, isSignedIn]);

  if (!isLoaded || view.kind === "loading" || isSignedIn) return <p role="status" className="text-muted">{c.joinLoading}</p>;
  const email = (view.kind === "sign_in" && view.email) || who?.email;
  return (
    <div className="flex w-full flex-col items-center gap-3" data-join-step={view.kind}>
      {who && <p className="max-w-md text-center text-ink-body" data-join-for>{c.joinFor(who.name, who.email)}</p>}
      {view.kind === "sign_in" && view.note && (
        <p role={view.tone === "warn" ? "alert" : "status"} className={`max-w-md text-center ${view.tone === "warn" ? "text-warn" : "text-ink-body"}`} data-join-note>{view.note}</p>
      )}
      {view.kind === "sign_up"
        ? <SignUp routing="hash" forceRedirectUrl="/" signInForceRedirectUrl="/" />
        : <SignIn routing="hash" forceRedirectUrl="/" signUpForceRedirectUrl="/" initialValues={email ? { emailAddress: email } : undefined} />}
    </div>
  );
}

export default function JoinPage() {
  return (
    <>
      <PageHeader title={c.joinTitle} subtitle={c.joinBody} />
      <Panel title={c.joinPanel} icon={UserPlus} id="join">
        <div className="flex justify-center py-2" data-join>
          {backendMode ? <ClerkJoin /> : <p className="text-ink-body">{c.joinOff}</p>}
        </div>
      </Panel>
    </>
  );
}
