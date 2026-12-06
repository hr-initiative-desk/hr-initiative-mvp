"use client";

// The OAuth consent page for MCP apps (Claude on the web, ChatGPT). The request is checked on the server (/api/oauth/client) and
// the answer is sent to /api/oauth/authorize, which takes the person from their Clerk session. This page only shows the choice.
import { useEffect, useState } from "react";
import { Check, KeyRound, Plug, ShieldCheck, TriangleAlert, X } from "lucide-react";
import { SignInButton, useAuth } from "@clerk/nextjs";
import { backendMode } from "@/lib/config";
import { Button, Chip, Panel } from "@/ui/kit";
import { oauth as c } from "@/ui/copy/oauth";

type Ask = { name: string; redirectHost: string; known: boolean; scope: "read" | "propose" };
const PARAMS = ["response_type", "client_id", "redirect_uri", "code_challenge", "code_challenge_method", "state", "scope", "resource"] as const;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="mx-auto grid min-h-dvh w-full max-w-[640px] content-center px-[max(4vw,16px)] py-10">
      <h1 className="mb-4 font-display text-2xl font-semibold text-ink">{c.brand}</h1>
      <Panel title={c.title} icon={Plug} id="consent">{children}</Panel>
    </main>
  );
}

function Consent() {
  const { isLoaded, isSignedIn } = useAuth();
  const [params, setParams] = useState<Record<string, string> | null>(null);
  const [ask, setAsk] = useState<Ask | "bad" | null>(null);
  const [scope, setScope] = useState<"read" | "propose">("read");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const p: Record<string, string> = {};
    for (const k of PARAMS) { const v = q.get(k); if (v !== null) p[k] = v; }
    queueMicrotask(() => setParams(p));
    fetch(`/api/oauth/client?${new URLSearchParams(p)}`).then(async (r) => {
      if (!r.ok) { setAsk("bad"); return; }
      const a = await r.json() as Ask;
      setAsk(a); setScope(a.scope);
    }, () => setAsk("bad"));
  }, []);

  const answer = async (decision: "allow" | "deny") => {
    if (!params || busy) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/oauth/authorize", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...params, scope, decision }) });
      const body = await r.json() as { redirect?: string; error?: string };
      if (!r.ok || !body.redirect) { setMsg(body.error === "too_many" ? c.tooMany : c.failed); setBusy(false); return; }
      setMsg(c.done);
      window.location.assign(body.redirect);
    } catch { setMsg(c.failed); setBusy(false); }
  };

  if (ask === null) return <p className="text-muted" role="status">{c.checking}</p>;
  if (ask === "bad") return <p className="text-ink-body" role="alert">{c.bad}</p>;
  return (
    <>
      <p className="text-lg font-semibold text-ink">{c.asks(ask.name)}</p>
      <p className="mt-1 text-sm text-muted">{c.sendsTo(ask.redirectHost)}</p>
      {ask.known ? null : <p className="mt-2 flex gap-2 text-sm font-semibold text-ink"><TriangleAlert size={18} aria-hidden className="shrink-0 text-warn" />{c.unverified}</p>}
      {!isLoaded ? null : !isSignedIn ? (
        <div className="mt-5">
          <p className="text-ink-body">{c.signInFirst}</p>
          <SignInButton mode="modal" forceRedirectUrl={typeof window === "undefined" ? undefined : window.location.href} signUpForceRedirectUrl={typeof window === "undefined" ? undefined : window.location.href}>
            <Button className="mt-3" variant="primary" icon={KeyRound}>{c.signIn}</Button>
          </SignInButton>
        </div>
      ) : (
        <>
          <fieldset className="mt-5">
            <legend className="mb-1.5 text-sm font-semibold text-ink">{c.scope}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["read", "propose"] as const).map((s) => (
                <label key={s} className={`flex cursor-pointer gap-2.5 rounded-lg border px-3 py-2.5 transition-colors duration-150 hover:bg-stone ${scope === s ? "border-laurel bg-laurel-soft" : "border-line-strong bg-raised"}`}>
                  <input type="radio" name="oauth-scope" value={s} checked={scope === s} onChange={() => setScope(s)} className="mt-1 accent-[var(--laurel)]" />
                  <span><span className="block font-semibold text-ink">{c.scopes[s].label}</span><span className="block text-sm text-ink-body">{c.scopes[s].hint}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <ul className="mt-4 flex flex-col gap-2">
            {c.never.map((t) => <li key={t} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2.5 text-ink-body"><ShieldCheck size={18} aria-hidden className="mt-0.5 text-ok" />{t}</li>)}
          </ul>
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Button variant="primary" icon={Check} disabled={busy} onClick={() => void answer("allow")}>{busy ? c.allowing : c.allow}</Button>
            <Button icon={X} disabled={busy} onClick={() => void answer("deny")}>{c.deny}</Button>
            {msg ? <span role="status"><Chip className="whitespace-normal">{msg}</Chip></span> : null}
          </div>
        </>
      )}
    </>
  );
}

export default function ConsentPage() {
  return <Shell>{backendMode ? <Consent /> : <p className="text-ink-body">{c.notReady}</p>}</Shell>;
}
