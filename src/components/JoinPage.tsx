"use client";

// Where an invite lands. Clerk sends the invited person here with ?__clerk_ticket=... (and __clerk_status), and the prebuilt
// <SignUp /> or <SignIn /> reads that ticket from the address, so the email is filled in and sign-up works under invite-only.
// The desk's own ?invite= token was already moved to this tab's storage by the desk provider; it is accepted after sign-in.
import { useEffect, useState } from "react";
import { SignIn, SignUp, useAuth } from "@clerk/nextjs";
import { UserPlus } from "lucide-react";
import { backendMode } from "@/lib/config";
import { PageHeader, Panel } from "@/ui/kit";
import { invites as c } from "@/ui/copy/invites";

function ClerkJoin() {
  const { isLoaded, isSignedIn } = useAuth();
  const [status, setStatus] = useState<"sign_up" | "sign_in" | null>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const hasTicket = q.has("__clerk_ticket");
    queueMicrotask(() => setStatus(hasTicket && q.get("__clerk_status") !== "sign_in" ? "sign_up" : "sign_in"));
  }, []);
  useEffect(() => { if (isLoaded && isSignedIn) window.location.replace("/"); }, [isLoaded, isSignedIn]);
  if (!isLoaded || !status || isSignedIn) return <p role="status" className="text-muted">{c.joinLoading}</p>;
  return status === "sign_up"
    ? <SignUp routing="hash" forceRedirectUrl="/" signInForceRedirectUrl="/" />
    : <SignIn routing="hash" forceRedirectUrl="/" signUpForceRedirectUrl="/" />;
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
