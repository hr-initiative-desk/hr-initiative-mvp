"use client";

// Settings: "Connect Claude or ChatGPT". Makes a personal key (only its fingerprint is stored), shows it once with setup steps,
// tests it with a real MCP handshake, lists connections with a revoke button, and shows recent calls (counts only).
// Every rule is enforced on the server (convex/mcp.ts); this panel only shows the controls.
import { useCallback, useEffect, useState } from "react";
import { Check, ClipboardCopy, KeyRound, Plug, PlugZap, ShieldOff, TriangleAlert } from "lucide-react";
import { useDesk, type DeskConnect, type McpCall, type McpToken } from "@/components/desk/DeskProvider";
import { Button, Chip, Empty, Field, fieldClass, Panel, RunWhile } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { clock } from "@/ui/format";
import { errorCode } from "@/lib/data/convex";
import { newToken, snippets, testConnection, type TestResult } from "@/lib/mcp/client";
import { connect as c } from "@/ui/copy/connect";

type Scope = "read" | "propose";
type How = "claudeCode" | "claudeDesktop" | "other";
const HOWS: How[] = ["claudeCode", "claudeDesktop", "other"];
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

function CopyBlock({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-line bg-stone px-3 py-2 font-mono text-[0.8125rem] leading-5 text-ink" aria-label={label}>{text}</pre>
      <Button size="sm" icon={copied ? Check : ClipboardCopy} aria-label={`${c.copy}: ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* clipboard blocked */ } }}>{copied ? c.copied : c.copy}</Button>
    </div>
  );
}

/** `api` lets Settings show a read-only preview with sample data to guests (src/lib/settings/preview.ts). */
export default function ConnectApps({ api: given }: { api?: DeskConnect | null } = {}) {
  const desk = useDesk();
  const api = given ?? desk.live?.connect ?? null;
  const [tokens, setTokens] = useState<McpToken[]>([]);
  const [calls, setCalls] = useState<McpCall[]>([]);
  const [label, setLabel] = useState("");
  const [scope, setScope] = useState<Scope>("read");
  const [fresh, setFresh] = useState<string | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [how, setHow] = useState<How>("claudeDesktop");
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [test, setTest] = useState<TestResult | null>(null);
  const url = typeof window === "undefined" ? "/api/mcp" : `${window.location.origin}/api/mcp`;

  const load = useCallback(async () => {
    if (!api) return;
    const [t, k] = await Promise.all([api.tokens(), api.calls()]);
    setTokens(t); setCalls(k);
  }, [api]);
  useEffect(() => {
    queueMicrotask(() => { void load().catch(() => { /* shown as empty */ }); });
    const timer = setInterval(() => { void load().catch(() => undefined); }, 15_000);
    return () => clearInterval(timer);
  }, [load]);

  const create = async () => {
    if (!api || busy) return;
    setBusy("create"); setTest(null);
    const token = newToken();
    try {
      setFreshId(await api.create(label.trim() || c.namePlaceholder, scope, token));
      setFresh(token); setLabel("");
      desk.say({ tone: "ok", text: c.made });
    } catch (e) { desk.say({ tone: "warn", text: errorCode(e) === "Conflict" ? c.tooMany : c.failed }); }
    finally { setBusy(null); await load().catch(() => undefined); }
  };
  const revoke = async (id: string) => {
    if (!api || busy) return;
    setBusy(`revoke:${id}`);
    try { await api.revoke(id); if (id === freshId) { setFresh(null); setTest(null); } desk.say({ tone: "ok", text: c.revoked }); }
    catch { desk.say({ tone: "warn", text: c.failed }); }
    finally { setBusy(null); setConfirm(null); await load().catch(() => undefined); }
  };
  const runTest = async () => {
    if (!fresh || busy) return;
    setBusy("test");
    setTest(await testConnection(url, fresh, localDay()));
    setBusy(null);
    await load().catch(() => undefined);
  };

  return (
    <Panel title={c.title} icon={Plug} id="connect" meta={api && tokens.length ? `${tokens.length}` : undefined}>
      <p className="max-w-[62ch] text-ink-body">{c.intro}</p>
      {!api ? <p className="mt-3 text-sm text-muted">{c.guest}</p> : (
        <>
          <div className="mt-4 rounded-lg border border-line bg-raised p-4">
            <h3 className="text-sm font-semibold text-ink">{c.webTitle}</h3>
            <ol className="mt-2 grid list-decimal gap-1 pl-5 text-sm text-ink-body">{c.webSteps.map((s) => <li key={s}>{s}</li>)}</ol>
            <CopyBlock text={url} label={c.serverUrl} />
          </div>
          <h3 className="mt-6 text-sm font-semibold text-ink">{c.keyTitle}</h3>
          <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); void create(); }}>
            <Field label={c.name}><input className={fieldClass} value={label} maxLength={60} placeholder={c.namePlaceholder} onChange={(e) => setLabel(e.target.value)} /></Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-semibold text-ink">{c.scope}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {(["read", "propose"] as const).map((s) => (
                  <label key={s} className={`flex cursor-pointer gap-2.5 rounded-lg border px-3 py-2.5 transition-colors duration-150 hover:bg-stone ${scope === s ? "border-laurel bg-laurel-soft" : "border-line-strong bg-raised"}`}>
                    <input type="radio" name="mcp-scope" value={s} checked={scope === s} onChange={() => setScope(s)} className="mt-1 accent-[var(--laurel)]" />
                    <span><span className="block font-semibold text-ink">{c.scopes[s].label}</span><span className="block text-sm text-ink-body">{c.scopes[s].hint}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div><Button type="submit" variant="primary" icon={KeyRound} disabled={busy !== null}>{busy === "create" ? c.creating : c.create}</Button></div>
          </form>

          {fresh ? (
            <div className="mt-5 rounded-lg border border-laurel bg-laurel-soft p-4" role="region" aria-label={c.tokenTitle}>
              <p className="flex items-center gap-2 font-semibold text-ink"><KeyRound size={18} aria-hidden />{c.tokenTitle}</p>
              <p className="mt-1 text-sm text-ink-body">{c.tokenOnce}</p>
              <CopyBlock text={fresh} label={c.tokenTitle} />
              <p className="mt-4 text-sm font-semibold text-ink">{c.serverUrl}</p>
              <CopyBlock text={url} label={c.serverUrl} />
              <p className="mt-4 text-sm font-semibold text-ink">{c.howTitle}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={c.howTitle}>
                {HOWS.map((h) => <Button key={h} size="sm" aria-pressed={how === h} onClick={() => setHow(h)}>{c.how[h].label}</Button>)}
              </div>
              <p className="mt-2 text-sm text-ink-body">{c.how[how].hint}</p>
              <CopyBlock text={snippets(url, fresh)[how]} label={c.how[how].label} />
              <p className="mt-3 text-sm font-semibold text-ink">{c.tryAsk}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button icon={PlugZap} disabled={busy !== null} onClick={() => void runTest()}>{busy === "test" ? c.testing : c.test}</Button>
                <Button variant="ghost" onClick={() => { setFresh(null); setTest(null); }}>{c.done}</Button>
                <RunWhile on={busy === "test"} label={runs.mcpTest.label} expectMs={3000} failed={test && !test.ok ? c.testFail : null} className="basis-full" testId="mcp-run" />
                {test ? <span role="status">{test.ok ? <Chip tone="ok" icon={Check}>{c.testOk(test.tools, test.cards)}</Chip> : <Chip tone="warn" icon={TriangleAlert}>{c.testFail}</Chip>}</span> : null}
              </div>
            </div>
          ) : null}

          <h3 className="mt-6 text-sm font-semibold text-ink">{c.listTitle}</h3>
          {tokens.length === 0 ? <div className="mt-2"><Empty>{c.none}</Empty></div> : (
            <ul className="mt-2 grid gap-2" aria-label={c.listTitle}>
              {tokens.map((t) => (
                <li key={t.id} className="rounded-lg border border-line bg-raised px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{t.label}</span>
                    <Chip tone={t.scope === "propose" ? "laurel" : "neutral"}>{c.scopes[t.scope].label}</Chip>
                    <Chip tone={t.lastUsedAt ? "ok" : "neutral"}>{t.lastUsedAt ? c.active : c.neverUsed}</Chip>
                    {t.prefix === "OAuth" ? <Chip>{c.signedIn}</Chip> : <code className="text-sm text-muted">{t.prefix}…</code>}
                    <span className="ml-auto">
                      {confirm === t.id ? (
                        <span className="flex flex-wrap items-center gap-2" role="group" aria-label={c.revokeAsk}>
                          <span className="text-sm font-semibold text-ink">{c.revokeAsk}</span>
                          <Button size="sm" variant="primary" icon={ShieldOff} disabled={busy !== null} onClick={() => void revoke(t.id)}>{c.revokeGo}</Button>
                          <Button size="sm" onClick={() => setConfirm(null)}>{c.cancel}</Button>
                        </span>
                      ) : <Button size="sm" icon={ShieldOff} aria-label={`${c.revoke}: ${t.label}`} onClick={() => setConfirm(t.id)}>{c.revoke}</Button>}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{c.created(clock(t.createdAt))}{t.lastUsedAt ? `. ${c.lastUsed(clock(t.lastUsedAt))}` : ""}</p>
                </li>
              ))}
            </ul>
          )}

          <h3 className="mt-6 text-sm font-semibold text-ink">{c.callsTitle}</h3>
          <p className="mt-1 text-sm text-muted">{c.callsIntro}</p>
          {calls.length === 0 ? <div className="mt-2"><Empty>{c.noCalls}</Empty></div> : (
            <ol className="mt-2 grid gap-1.5" aria-label={c.callsTitle}>
              {calls.slice(0, 8).map((k) => (
                <li key={k.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-ink">{c.tool[k.tool] ?? k.tool}</span>
                  <span className="text-muted">{c.by(k.app)}</span>
                  {k.ok ? <Chip>{c.results(k.count)}</Chip> : <Chip tone="warn">{c.callFailed}</Chip>}
                  <time className="ml-auto text-xs text-muted" dateTime={k.at}>{clock(k.at)}</time>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </Panel>
  );
}
