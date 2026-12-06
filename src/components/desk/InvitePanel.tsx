"use client";

// Invite teammates (Settings, owner only). Email, name, role and an optional title; the list below shows who is waiting
// and who has joined, with Resend, Revoke and a ready-to-paste WhatsApp message. Every action is checked on the server
// (convex/team.ts through /api/team/invites); this panel only shows the controls to someone the server says is an owner.
import { useCallback, useEffect, useState } from "react";
import { Check, ClipboardCopy, Link2, MailCheck, RotateCw, Send, UserPlus, XCircle } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Button, Chip, Empty, Field, fieldClass, Panel, Row, Rows, RunWhile, selectClass } from "@/ui/kit";
import { runs } from "@/ui/copy/progress";
import { inviteMessage, MAX_EMAIL, MAX_INVITE_NAME, MAX_INVITE_TITLE, type InviteRole, type InviteView } from "@/lib/team/invite";
import type { InviteApi } from "@/lib/team/client";
import { invites as c } from "@/ui/copy/invites";
import { copy } from "@/ui/copy";

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

function CopyButton({ text, label, icon, id }: { text: string; label: string; icon: typeof ClipboardCopy; id: string }) {
  const desk = useDesk();
  const [done, setDone] = useState(false);
  return (
    <Button size="sm" icon={done ? Check : icon} data-copy={id} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setDone(true); desk.say({ tone: "ok", text: c.copied }); setTimeout(() => setDone(false), 2500); }
      catch { desk.say({ tone: "warn", text: c.copyFailed }); }
    }}>{label}</Button>
  );
}

export default function InvitePanel({ api, deskName, from }: { api: InviteApi; deskName: string; from: string }) {
  const desk = useDesk();
  const [list, setList] = useState<InviteView[]>([]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<InviteRole>("member");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  // The last invite sent, so its WhatsApp message is one click away right after sending.
  const [fresh, setFresh] = useState<{ id: string; link: string } | null>(null);

  // "Now" for the expired chip, taken when the list loads (render stays pure).
  const [now, setNow] = useState(0);
  const load = useCallback(async () => { const l = await api.list(); setNow(Date.now()); setList(l); }, [api]);
  useEffect(() => { queueMicrotask(() => { void load().catch(() => { /* shown as empty */ }); }); }, [load]);

  const msgFor = (i: InviteView, link: string) => inviteMessage(i, deskName, link, from);
  const linkOf = (i: InviteView) => (fresh?.id === i.id ? fresh.link : i.link);

  const send = async () => {
    if (busy) return;
    setBusy("send"); setError(null);
    const r = await api.send({ email, name, role, title: title.trim() ? title : null });
    setBusy(null);
    if (!r.ok) { setError(c.errors[r.error] ?? c.errors.other); return; }
    setFresh({ id: r.id, link: r.link });
    desk.say({ tone: "ok", text: api.demo ? c.demoSent(name.trim()) : r.emailed ? c.sent(name.trim()) : c.linkOnly(name.trim()) });
    setEmail(""); setName(""); setTitle(""); setRole("member");
    await load().catch(() => undefined);
  };
  const act = async (key: string, fn: () => Promise<{ ok: boolean; error?: string; id?: string; link?: string; providerOk?: boolean }>, ok: string) => {
    if (busy) return;
    setBusy(key);
    const r = await fn();
    setBusy(null); setAsking(null);
    if (r.ok && r.providerOk === false) desk.say({ tone: "warn", text: key.startsWith("resend") ? c.resendPartial : c.revokePartial });
    else if (r.ok) { if (r.id && r.link) setFresh({ id: r.id, link: r.link }); desk.say({ tone: "ok", text: ok }); }
    else desk.say({ tone: "warn", text: c.errors[r.error ?? "other"] ?? c.errors.other });
    await load().catch(() => undefined);
  };

  const status = (i: InviteView) => {
    if (i.status === "accepted") return <Chip tone="ok" icon={MailCheck}>{c.joined}</Chip>;
    if (i.status === "revoked") return <Chip>{c.revoked}</Chip>;
    if (i.status === "failed") return <Chip tone="danger">{c.failedChip}</Chip>;
    if (Date.parse(i.expiresAt) <= now) return <Chip tone="warn">{c.expiredChip}</Chip>;
    return <Chip tone="laurel">{c.pending}</Chip>;
  };
  const open = list.filter((i) => i.status === "pending" || i.status === "failed").length;

  return (
    <Panel title={c.title} icon={UserPlus} id="invite" meta={open ? `${open} ${c.pending.toLowerCase()}` : undefined}>
      <p className="max-w-[62ch] text-ink-body">{c.body}</p>
      {api.demo ? <p className="mt-2 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-muted">{c.guestNote}</p> : null}
      <form className="mt-4 grid grid-cols-1 items-start gap-3 sm:grid-cols-2" aria-label={c.title} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <Field label={c.email} hint={c.emailHint}><input className={fieldClass} type="email" required autoComplete="off" inputMode="email" maxLength={MAX_EMAIL} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></Field>
        <Field label={c.name}><input className={fieldClass} required autoComplete="off" maxLength={MAX_INVITE_NAME} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nia Brooks" /></Field>
        <Field label={c.role}>
          <select className={selectClass} value={role} onChange={(e) => setRole(e.target.value === "owner" ? "owner" : "member")}>
            <option value="member">{c.roleMember}</option>
            <option value="owner">{c.roleOwner}</option>
          </select>
        </Field>
        <Field label={c.title_} hint={c.titleHint}><input className={fieldClass} autoComplete="off" maxLength={MAX_INVITE_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Benefits partner" /></Field>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" variant="primary" icon={Send} disabled={busy !== null || !email.trim() || !name.trim()}>{busy === "send" ? c.sending : c.send}</Button>
          {error ? <p role="alert" className="text-sm font-semibold text-danger">{error}</p> : null}
        </div>
        <RunWhile on={busy === "send"} label={runs.invite.label} expectMs={api.demo ? 600 : 3500} failed={error} className="sm:col-span-2" testId="invite-run" />
      </form>

      <div className="mt-5">
        {list.length === 0 ? <Empty>{c.none}</Empty> : (
          <Rows label={c.title}>
            {list.map((i) => {
              const link = linkOf(i);
              const live = i.status === "pending" && Date.parse(i.expiresAt) > now;
              return (
                <Row
                  key={i.id}
                  title={<span className="flex flex-wrap items-center gap-2">{i.name}<span className="font-normal text-muted">{i.email}</span></span>}
                  meta={<>
                    {status(i)}
                    <Chip tone={i.role === "owner" ? "laurel" : "neutral"}>{i.role === "owner" ? copy.settings.owner : copy.settings.member}</Chip>
                    {i.title ? <span>{i.title}</span> : null}
                    {i.status === "pending" ? <Chip>{api.demo ? c.preview : i.emailed ? c.emailed : c.notEmailed}</Chip> : null}
                    <span>{i.status === "accepted" && i.acceptedAt ? c.joinedOn(day(i.acceptedAt)) : live ? c.expires(day(i.expiresAt)) : c.sentOn(day(i.createdAt))}</span>
                  </>}
                >
                  {i.status === "accepted" || i.status === "revoked" ? null : asking === i.id ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={c.revokeAsk}>
                      <span className="text-sm font-semibold text-ink">{c.revokeAsk}</span>
                      <Button size="sm" variant="primary" icon={XCircle} disabled={busy !== null} onClick={() => act(`revoke:${i.id}`, () => api.revoke(i.id), c.revokedDone)}>{c.revokeGo}</Button>
                      <Button size="sm" onClick={() => setAsking(null)}>{c.cancel}</Button>
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {live && link ? <CopyButton id={`msg-${i.id}`} text={msgFor(i, link)} label={c.copyMsg} icon={ClipboardCopy} /> : null}
                      {live && link ? <CopyButton id={`link-${i.id}`} text={link} label={c.copyLink} icon={Link2} /> : null}
                      <Button size="sm" icon={RotateCw} disabled={busy !== null} onClick={() => act(`resend:${i.id}`, () => api.resend(i.id), c.resent)}>{c.resend}</Button>
                      <Button size="sm" icon={XCircle} disabled={busy !== null} onClick={() => setAsking(i.id)}>{c.revoke}</Button>
                    </div>
                  )}
                </Row>
              );
            })}
          </Rows>
        )}
      </div>
    </Panel>
  );
}
