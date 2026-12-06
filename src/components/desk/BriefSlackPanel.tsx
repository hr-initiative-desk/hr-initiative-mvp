"use client";

// Settings: "Post the Monday brief to Slack". An owner pastes a Slack incoming webhook link for one channel; the desk posts the
// brief there every Monday at 8 AM their time. Post one now, Turn off, a preview and the post history. Every rule is enforced on
// the server (convex/briefSlack.ts K1 to K7); the link is never sent back to this page.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellOff, Eye, EyeOff, Hash, Send, TriangleAlert } from "lucide-react";
import { useDesk, type BriefSlackSetup, type DeskBriefSlack } from "@/components/desk/DeskProvider";
import { Button, Chip, Empty, Field, fieldClass, Panel, RunWhile } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { clock } from "@/ui/format";
import { errorCode } from "@/lib/data/convex";
import { localNow, localParts } from "@/lib/brief/email";
import { buildBriefSlack, cleanLabel, cleanWebhook } from "@/lib/brief/slack";
import { briefSlack as c } from "@/ui/copy/briefSlack";

const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const dayLabel = (ymd: string) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
/** Slack mrkdwn back to plain text for the preview: entities decoded, *bold* kept as bold. React escapes the rest. */
const plain = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
function Mrk({ text }: { text: string }) {
  return <>{plain(text).split("\n").map((line, i) => (
    <span key={i} className={`block ${line.startsWith(">") ? "border-l-2 border-line pl-2 italic text-ink-body" : ""}`}>
      {line.replace(/^>/, "").split(/(\*[^*]+\*)/g).map((part, j) => part.startsWith("*") && part.endsWith("*") && part.length > 2 ? <strong key={j}>{part.slice(1, -1)}</strong> : <span key={j}>{part}</span>)}
    </span>
  ))}</>;
}
type Blk = { type: string; text?: { text: string }; fields?: { text: string }[]; elements?: { text?: { text: string } | string; type?: string }[] };

/** `api` lets Settings show a read-only preview with sample data to guests (src/lib/settings/preview.ts). */
export default function BriefSlackPanel({ deskName, api: given }: { deskName: string; api?: DeskBriefSlack | null }) {
  const desk = useDesk();
  const api = given ?? desk.live?.briefSlack ?? null;
  const [data, setData] = useState<BriefSlackSetup | null>(null);
  const [hook, setHook] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  // Why the last send failed, so its progress card ends failed instead of done.
  const [nowErr, setNowErr] = useState<string | null>(null);
  const [preview, setPreview] = useState(Boolean(given)); // the guest preview opens it, since its toggle is disabled
  const typing = useRef(false);
  const tz = useMemo(() => browserZone(), []);

  const load = useCallback(async () => {
    if (!api) return;
    const d = await api.get();
    setData(d);
    if (d.owner && d.setup && !typing.current) setLabel(d.setup.label);
  }, [api]);
  useEffect(() => { queueMicrotask(() => { void load().catch(() => { /* shown as empty */ }); }); }, [load]);

  const post = useMemo(() => {
    if (!preview) return null;
    const l = localParts(new Date(), tz, -new Date().getTimezoneOffset());
    return buildBriefSlack({ items: desk.shareableItems, now: localNow(l), deskName, deskUrl: typeof window === "undefined" ? "/" : `${window.location.origin}/` });
  }, [preview, desk.shareableItems, deskName, tz]);

  if (!api) return <Panel title={c.title} icon={Hash} id="brief-slack"><p className="max-w-[62ch] text-ink-body">{c.guest}</p></Panel>;
  if (data && !data.owner) return <Panel title={c.title} icon={Hash} id="brief-slack"><p className="max-w-[62ch] text-ink-body">{c.ownerOnly}</p></Panel>;

  const setup = data?.owner ? data.setup : null;
  const on = !!setup?.enabled;
  const hookOk = hook.trim() === "" ? !!setup : cleanWebhook(hook) !== null;
  const labelOk = cleanLabel(label) !== null;
  const badHook = hook.trim() !== "" && cleanWebhook(hook) === null;
  const changed = hook.trim() !== "" || (setup ? cleanLabel(label) !== setup.label : true);

  const run = async (key: string, fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(key); setNowErr(null);
    try { desk.say({ tone: "ok", text: await fn() }); }
    catch (e) {
      const code = errorCode(e);
      const why = code === "RateLimited" ? c.rateLimited : code === "Invalid" && key === "now" ? c.needOn : code === "Invalid" ? (labelOk ? c.badWebhook : c.badLabel) : key === "now" ? c.postFailed : c.failed;
      if (key === "now") setNowErr(why);
      desk.say({ tone: "warn", text: why });
    }
    finally { setBusy(null); typing.current = false; await load().catch(() => undefined); }
  };
  const save = () => hookOk && labelOk && run("save", async () => { await api.save(hook.trim(), label, tz, -new Date().getTimezoneOffset()); setHook(""); return c.saved; });
  const off = () => run("off", async () => { await api.turnOff(); return c.off; });
  const now = () => run("now", async () => { const r = await api.postNow(); if (r.status === "failed") throw new Error("failed"); return c.postedNow; });

  const state = on ? { tone: "ok" as const, label: c.stateOn, hint: setup?.next ? c.stateOnHint(dayLabel(setup.next), setup.label) : "" } : { tone: "neutral" as const, label: c.stateOff, hint: c.stateOffHint };
  const history = data?.owner ? data.history : [];

  return (
    <Panel title={c.title} icon={Hash} id="brief-slack" meta={data ? <span role="status"><Chip tone={state.tone} icon={on ? undefined : BellOff}>{state.label}</Chip></span> : undefined}>
      <p className="max-w-[62ch] text-ink-body">{c.intro}</p>
      <p className="mt-2 text-sm text-ink-body">{state.hint}</p>

      {!setup ? (
        <div className="mt-3 rounded-lg border border-line bg-raised px-3 py-2.5">
          <p className="text-sm font-semibold text-ink">{c.howTitle}</p>
          <ol className="mt-1.5 grid list-decimal gap-1 pl-5 text-sm text-ink-body">{c.howSteps.map((s) => <li key={s}>{s}</li>)}</ol>
        </div>
      ) : null}

      <div className="mt-4 grid max-w-md gap-3">
        <Field label={c.label}>
          <input className={fieldClass} placeholder={c.labelPlaceholder} value={label} maxLength={60} onChange={(e) => { setLabel(e.target.value); typing.current = true; }} />
        </Field>
        <Field label={c.webhook} hint={badHook ? <span className="text-danger">{c.badWebhook}</span> : setup ? `${c.webhookSaved(setup.last4)} ${c.webhookHint}` : c.webhookHint}>
          <input type="password" autoComplete="off" spellCheck={false} className={fieldClass} placeholder={c.webhookPlaceholder} value={hook} aria-invalid={badHook || undefined}
            onChange={(e) => { setHook(e.target.value); typing.current = true; }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }} />
        </Field>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!on || changed ? <Button variant="primary" icon={Hash} disabled={!hookOk || !labelOk || busy !== null} onClick={() => void save()}>{on ? c.save : c.turnOn}</Button> : null}
        <Button icon={Send} disabled={!on || busy !== null} onClick={() => void now()}>{busy === "now" ? c.posting : c.postNow}</Button>
        <Button icon={preview ? EyeOff : Eye} aria-expanded={preview} aria-controls="brief-slack-preview" onClick={() => setPreview((x) => !x)}>{preview ? c.hidePreview : c.preview}</Button>
        {on ? <Button variant="ghost" icon={BellOff} disabled={busy !== null} onClick={() => void off()}>{c.turnOff}</Button> : null}
      </div>
      <RunWhile on={busy === "now"} label={runs.slackNow.label} expectMs={3000} failed={nowErr} className="mt-3" testId="slack-run" />

      {post ? (
        <div id="brief-slack-preview" className="mt-4 rounded-lg border border-line bg-surface p-3 text-sm text-ink" aria-label={c.previewTitle} role="group">
          {(post.blocks as Blk[]).map((b, i) => {
            if (b.type === "header") return <p key={i} className="font-display text-lg font-bold">{b.text?.text}</p>;
            if (b.type === "divider") return <hr key={i} className="my-2 border-line" />;
            if (b.type === "section" && b.fields) return <div key={i} className="my-1 grid grid-cols-2 gap-1 sm:grid-cols-3">{b.fields.map((f) => <span key={f.text}><Mrk text={f.text} /></span>)}</div>;
            if (b.type === "section") return <div key={i} className="my-1.5"><Mrk text={b.text?.text ?? ""} /></div>;
            if (b.type === "actions") return <div key={i} className="my-2"><span className="inline-block rounded-md border border-line px-3 py-1 font-semibold">{c.open}</span></div>;
            if (b.type === "context") return <p key={i} className="text-xs text-muted"><Mrk text={String((b.elements?.[0] as { text?: string })?.text ?? "")} /></p>;
            return null;
          })}
        </div>
      ) : null}

      <h3 className="mt-5 text-sm font-semibold text-ink">{c.historyTitle}</h3>
      {history.length === 0 ? <div className="mt-2"><Empty>{c.historyEmpty}</Empty></div> : (
        <ul className="mt-2 grid gap-1.5" aria-label={c.historyTitle}>
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center gap-2 text-sm text-ink-body">
              <span className="tabular-nums text-muted">{clock(h.at)}</span>
              {h.kind !== "off" ? <Chip>{c.kind[h.kind]}</Chip> : null}
              <Chip tone={h.status === "sent" ? "ok" : h.status === "failed" ? "danger" : "neutral"} icon={h.status === "failed" ? TriangleAlert : undefined}>{c.status[h.status] ?? h.status}</Chip>
              <span>{h.label}</span>
              {h.kind !== "off" ? <span className="text-muted">{c.cards(h.cards)}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
