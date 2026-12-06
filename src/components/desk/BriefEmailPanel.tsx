"use client";

// Settings: "Email the Monday brief". An owner types one address and the desk emails the brief every Monday at 8 AM their time.
// Send me one now, Turn off, a preview of exactly what goes out, and the send history. Every rule is enforced on the server
// (convex/briefMail.ts B1 to B7); this panel only shows the controls. The preview runs the same builder the server sends with.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellOff, Eye, EyeOff, Mail, Send, TriangleAlert } from "lucide-react";
import { useDesk, type BriefMailSetup, type DeskBriefMail } from "@/components/desk/DeskProvider";
import { Button, Chip, Empty, Field, fieldClass, Panel, RunWhile } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { clock } from "@/ui/format";
import { errorCode } from "@/lib/data/convex";
import { buildBriefEmail, cleanEmail, localNow, localParts } from "@/lib/brief/email";
import { briefEmail as c } from "@/ui/copy/briefEmail";

const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const dayLabel = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });

/** `api` lets Settings show a read-only preview with sample data to guests (src/lib/settings/preview.ts). */
export default function BriefEmailPanel({ deskName, api: given }: { deskName: string; api?: DeskBriefMail | null }) {
  const desk = useDesk();
  const api = given ?? desk.live?.briefMail ?? null;
  const [data, setData] = useState<BriefMailSetup | null>(null);
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // Why the last send failed, so its progress card ends failed instead of done.
  const [nowErr, setNowErr] = useState<string | null>(null);
  const [preview, setPreview] = useState(Boolean(given)); // the guest preview opens it, since its toggle is disabled
  const tz = useMemo(() => browserZone(), []);
  // The saved address fills the box until the owner starts typing; a background reload never overwrites their typing.
  const typing = useRef(false);

  const load = useCallback(async () => {
    if (!api) return;
    const d = await api.get();
    setData(d);
    if (d.owner && d.setup && !typing.current) setEmail(d.setup.email);
  }, [api]);
  useEffect(() => { queueMicrotask(() => { void load().catch(() => { /* shown as empty */ }); }); }, [load]);

  const mail = useMemo(() => {
    if (!preview) return null;
    const l = localParts(new Date(), tz, -new Date().getTimezoneOffset());
    return buildBriefEmail({ items: desk.shareableItems, now: localNow(l), deskName, deskUrl: typeof window === "undefined" ? "/" : `${window.location.origin}/`, unsubscribeUrl: null });
  }, [preview, desk.shareableItems, deskName, tz]);

  if (!api) return <Panel title={c.title} icon={Mail} id="brief-email"><p className="max-w-[62ch] text-ink-body">{c.guest}</p></Panel>;
  if (data && !data.owner) return <Panel title={c.title} icon={Mail} id="brief-email"><p className="max-w-[62ch] text-ink-body">{c.ownerOnly}</p></Panel>;

  const setup = data?.owner ? data.setup : null;
  const live = data?.owner ? data.live : false;
  const on = !!setup?.enabled;
  const clean = cleanEmail(email);
  const bad = touched && email.trim() !== "" && !clean;
  const changed = clean !== null && clean !== setup?.email;

  const run = async (key: string, fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(key); setNowErr(null);
    try { desk.say({ tone: "ok", text: await fn() }); }
    catch (e) {
      const code = errorCode(e);
      const why = code === "RateLimited" ? c.rateLimited : code === "Conflict" ? c.optedOut : code === "Invalid" && key === "now" ? c.needAddress : code === "Invalid" ? c.badEmail : c.failed;
      if (key === "now") setNowErr(why);
      desk.say({ tone: "warn", text: why });
    }
    finally { setBusy(null); setTouched(false); typing.current = false; await load().catch(() => undefined); }
  };
  const save = () => clean && run("save", async () => { await api.save(clean, tz, -new Date().getTimezoneOffset()); return c.saved; });
  const off = () => run("off", async () => { await api.turnOff(); return c.off; });
  const now = () => run("now", async () => {
    const r = await api.sendNow();
    if (r.status === "failed") throw new Error("failed");
    return r.status === "dry_run" ? c.dryNow : c.sentNow;
  });

  const state = !on ? { tone: "neutral" as const, label: c.stateOff, hint: c.stateOffHint } : { tone: live ? ("ok" as const) : ("warn" as const), label: live ? c.stateOn : c.stateDry, hint: setup?.next ? c.stateOnHint(dayLabel(setup.next)) : "" };
  const history = data?.owner ? data.history : [];

  return (
    <Panel title={c.title} icon={Mail} id="brief-email" meta={data ? <span role="status"><Chip tone={state.tone} icon={on ? undefined : BellOff}>{state.label}</Chip></span> : undefined}>
      <p className="max-w-[62ch] text-ink-body">{c.intro}</p>
      <p className="mt-2 text-sm text-ink-body">{state.hint}{on && !live ? ` ${c.dryHint}` : ""}</p>

      <div className="mt-4 max-w-md">
        <Field label={c.to} hint={bad ? <span className="text-danger">{c.badEmail}</span> : c.toHint}>
          <input type="email" inputMode="email" autoComplete="email" className={fieldClass} placeholder={c.toPlaceholder} value={email} aria-invalid={bad || undefined}
            onChange={(e) => { setEmail(e.target.value); setTouched(true); typing.current = true; }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }} />
        </Field>
        {data?.owner && data.myEmail && data.myEmail !== clean ? (
          <button type="button" className="mt-1.5 rounded text-sm text-laurel underline decoration-dotted underline-offset-4 hover:decoration-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laurel" onClick={() => { setEmail(data.myEmail!); setTouched(true); }}>{c.useMine(data.myEmail)}</button>
        ) : null}
        <p className="mt-1.5 text-xs text-muted">{c.zone(tz)}</p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!on || changed ? <Button variant="primary" icon={Mail} disabled={!clean || busy !== null} onClick={() => void save()}>{on ? c.save : c.turnOn}</Button> : null}
        <Button icon={Send} disabled={!on || busy !== null} onClick={() => void now()}>{busy === "now" ? c.sending : c.sendNow}</Button>
        <Button icon={preview ? EyeOff : Eye} aria-expanded={preview} aria-controls="brief-email-preview" onClick={() => setPreview((x) => !x)}>{preview ? c.hidePreview : c.preview}</Button>
        {on ? <Button variant="ghost" icon={BellOff} disabled={busy !== null} onClick={() => void off()}>{c.turnOff}</Button> : null}
      </div>
      <RunWhile on={busy === "now"} label={runs.emailNow.label} expectMs={4000} failed={nowErr} className="mt-3" testId="email-run" />

      {mail ? (
        <div id="brief-email-preview" className="mt-4">
          <p className="text-sm font-semibold text-ink">{mail.subject}</p>
          {/* Our own escaped HTML (src/lib/brief/email.ts E3), still sandboxed with no scripts and no same-origin. */}
          <iframe title={c.previewTitle} sandbox="" srcDoc={mail.html} className="mt-2 h-[28rem] w-full rounded-lg border border-line bg-white" />
        </div>
      ) : null}

      <h3 className="mt-5 text-sm font-semibold text-ink">{c.historyTitle}</h3>
      {history.length === 0 ? <div className="mt-2"><Empty>{c.historyEmpty}</Empty></div> : (
        <ul className="mt-2 grid gap-1.5" aria-label={c.historyTitle}>
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-2 text-sm text-ink-body">
              <span className="tabular-nums text-muted">{clock(h.at)}</span>
              {h.kind !== "off" ? <Chip>{c.kind[h.kind]}</Chip> : null}
              <Chip tone={h.status === "sent" ? "ok" : h.status === "failed" ? "danger" : h.status === "dry_run" ? "warn" : "neutral"} icon={h.status === "failed" ? TriangleAlert : undefined}>{c.status[h.status]}</Chip>
              <span>{h.email}</span>
              {h.kind !== "off" ? <span className="text-muted">{c.cards(h.cards)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
