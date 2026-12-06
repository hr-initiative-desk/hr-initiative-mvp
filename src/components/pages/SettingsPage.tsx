"use client";

// Settings and admin, grouped by job: run the demo, manage the team, and see the AI's rules on this desk.
// Every owner action is checked on the server (convex/demo.ts, convex/admin.ts); this page only shows the controls.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, Check, Lock, RotateCcw, ShieldCheck, Sparkles, UserRound, Users } from "lucide-react";
import { useDesk, type DeskInfo, type DeskPerson } from "@/components/desk/DeskProvider";
import { Button, Chip, Empty, Field, PageHeader, Panel, Row, Rows, RunProgress, fieldClass } from "@/ui/kit";
import { Conflict } from "@/lib/data/types";
import MeetingSources from "@/components/desk/MeetingSources";
import AreasPanel from "@/components/desk/AreasPanel";
import AiActivity from "@/components/desk/AiActivity";
import InsightsPanel from "@/components/desk/InsightsPanel";
import ConnectApps from "@/components/desk/ConnectApps";
import BriefEmailPanel from "@/components/desk/BriefEmailPanel";
import BriefSlackPanel from "@/components/desk/BriefSlackPanel";
import InvitePanel from "@/components/desk/InvitePanel";
import { guestInvites } from "@/lib/team/client";
import { errorCode } from "@/lib/data/convex";
import { copy } from "@/ui/copy";
import TitleEdit from "@/components/desk/TitleEdit";
import Avatar from "@/components/desk/Avatar";
import { names as nc } from "@/ui/copy/names";
import { cleanDisplayName } from "@/lib/people/mine";

const c = copy.settings;
const READER_NAMES = copy.desk.readerNames;
/** Which demo fact gets the sealed chip, by its text, so reordering the list cannot move the lock. */
const SEALED_FACT = c.demoInside.findIndex((t) => t.includes("sealed"));

export default function SettingsPage() {
  const desk = useDesk();
  const admin = desk.live?.admin ?? null;
  const [info, setInfo] = useState<DeskInfo | null>(null);
  const [people, setPeople] = useState<DeskPerson[]>([]);
  // The last owner cannot step down (admin:setRole refuses it), so that button is not offered.
  const ownerCount = people.filter((p) => p.role === "owner").length;
  const [name, setName] = useState("");
  const [confirming, setConfirming] = useState(false);
  // Stepping down yourself cannot be undone by you (only an owner can change roles), so it asks first.
  const [stepDown, setStepDown] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const undoSeq = useRef(0);

  const load = useCallback(async () => {
    if (!admin) return;
    const [d, p] = await Promise.all([admin.currentDesk(), admin.people()]);
    setInfo(d); setPeople(p); if (d) setName(d.name);
  }, [admin]);
  useEffect(() => { queueMicrotask(() => { void load().catch(() => { /* shown as empty */ }); }); }, [load]);

  const owner = info?.role === "owner";
  // Invites: signed-in owners send real ones; the guest demo's "you" (an owner of the browser desk) gets a preview that emails nobody.
  const guestApi = useMemo(() => (typeof window === "undefined" ? null : guestInvites(window.localStorage, window.location.origin)), []);
  const inviteApi = admin ? (owner ? admin.invites ?? null : null) : desk.mode === "guest" && desk.role === "owner" ? guestApi : null;
  const run = async (key: string, fn: () => Promise<unknown>, ok: string, back?: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(key);
    try {
      await fn();
      // A reversible change (another person's role) gets the Undo toast; undo sets exactly the role it had before.
      desk.say(back ? { tone: "ok", text: ok, back: { id: `${key}:${++undoSeq.current}`, run: () => run(key, back, c.roleUndone) } } : { tone: "ok", text: ok });
    }
    catch (e) { desk.say({ tone: "warn", text: e instanceof Conflict || errorCode(e) === "Conflict" ? (key.startsWith("role") ? c.lastOwner : copy.desk.conflict) : c.failed }); }
    finally { setBusy(null); await load().catch(() => { /* next visit */ }); }
  };

  // A teammate's title lives on their People profile: the one linked to their account, else the one under their name.
  const titleOf = (p: DeskPerson) => (desk.profiles.find((x) => x.userId === p.userId) ?? desk.profiles.find((x) => !x.userId && x.name.toLowerCase() === p.name.toLowerCase()))?.title ?? null;
  const visible = desk.items.length;
  const readers = desk.readers.filter((r) => r !== "local");

  return (
    <>
      <PageHeader title={c.title} subtitle={c.subtitle} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <MeetingSources />
          <ConnectApps />
          <BriefEmailPanel deskName={info?.name ?? ""} />
          <BriefSlackPanel deskName={info?.name ?? ""} />
          <AreasPanel />
          <Panel title={c.demoTitle} icon={Sparkles} id="demo" meta={info ? c.generation(info.generation) : undefined}>
            <p className="max-w-[62ch] text-ink-body">{c.demoBody}</p>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label={c.demoTitle}>
              {c.demoInside.map((t, i) => <li key={t}><Chip tone={i === SEALED_FACT ? "seal" : "neutral"} icon={i === SEALED_FACT ? Lock : undefined}>{t}</Chip></li>)}
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button variant="primary" icon={Sparkles} disabled={desk.demoBusy || !desk.repo} onClick={() => desk.loadDemo()}>{desk.demoBusy ? copy.demo.loading : copy.demo.load}</Button>
              {desk.mode === "guest" ? <Button icon={RotateCcw} onClick={() => desk.reset()}>{copy.desk.reset}</Button> : null}
              <span className="text-sm text-muted">{c.demoTwice}</span>
            </div>
            {desk.demoRun ? <RunProgress className="mt-3" testId="demo-run" run={desk.demoRun} /> : null}
            {desk.mode === "guest" ? <p className="mt-3 text-sm text-muted">{c.guestReset}</p> : null}

            {admin ? (
              <div className="mt-5 rounded-lg border border-line bg-stone p-4">
                <p className="flex items-center gap-2 font-semibold text-ink"><Archive size={18} aria-hidden className="text-muted" />{c.freshTitle}</p>
                <p className="mt-1 max-w-[62ch] text-sm text-muted">{owner ? c.freshBody : c.ownersOnly}</p>
                {owner ? (
                  confirming ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label={c.freshAsk}>
                      <span className="text-sm font-semibold text-ink">{c.freshAsk}</span>
                      <Button variant="primary" icon={Archive} disabled={busy !== null} onClick={() => run("reset", async () => { setConfirming(false); await admin.reset(); }, c.freshDone)}>{c.freshGo}</Button>
                      <Button onClick={() => setConfirming(false)}>{c.cancel}</Button>
                    </div>
                  ) : <Button className="mt-3" icon={Archive} onClick={() => setConfirming(true)}>{c.freshTitle}</Button>
                ) : null}
              </div>
            ) : null}
          </Panel>

          <Panel title={c.teamTitle} icon={Users} id="team" meta={admin && people.length ? `${people.length}` : undefined}>
            {admin ? (
              <>
                {owner ? (
                  <form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void run("rename", () => admin.rename(name), c.renamed); }}>
                    <div className="min-w-[14rem] flex-1"><Field label={c.deskName}><input className={fieldClass} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></Field></div>
                    <Button type="submit" icon={Check} disabled={busy !== null || !name.trim() || name.trim() === info?.name}>{c.rename}</Button>
                  </form>
                ) : info ? <p className="mb-3 font-semibold text-ink">{info.name}</p> : null}
                {people.length === 0 ? <Empty>{copy.desk.noTeammates}</Empty> : (
                  <Rows label={c.teamTitle}>
                    {people.map((p) => (
                      <Row
                        key={p.userId}
                        title={<span className="flex items-center gap-2"><UserRound size={16} aria-hidden className="text-muted" />{p.name}{p.you ? <span className="font-normal text-muted">({c.you})</span> : null}</span>}
                        meta={<>
                          <Chip tone={p.role === "owner" ? "laurel" : "neutral"}>{p.role === "owner" ? c.owner : c.member}</Chip>
                          <TitleEdit name={p.name} userId={p.userId} title={titleOf(p)} />
                        </>}
                        actions={owner && !(p.role === "owner" && ownerCount === 1) ? (
                          p.you && p.role === "owner" ? (
                            stepDown ? (
                              <span className="flex flex-wrap items-center gap-2" role="group" aria-label={c.stepDownAsk}>
                                <span className="text-sm font-semibold text-ink">{c.stepDownAsk}</span>
                                <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => { setStepDown(false); void run(`role:${p.userId}`, () => admin.setRole(p.userId, "member"), c.roleSaved); }}>{c.stepDownGo}</Button>
                                <Button size="sm" onClick={() => setStepDown(false)}>{c.cancel}</Button>
                              </span>
                            ) : <Button size="sm" disabled={busy !== null} onClick={() => setStepDown(true)}>{c.makeMember}</Button>
                          ) : (
                            <Button size="sm" disabled={busy !== null} onClick={() => { const was = p.role; void run(`role:${p.userId}`, () => admin.setRole(p.userId, was === "owner" ? "member" : "owner"), c.roleSaved, () => admin.setRole(p.userId, was)); }}>
                              {p.role === "owner" ? c.makeMember : c.makeOwner}
                            </Button>
                          )
                        ) : undefined}
                      />
                    ))}
                  </Rows>
                )}
                <p className="mt-3 text-sm text-muted">{c.teamJoin}</p>
              </>
            ) : <p className="text-ink-body">{c.guestTeam}</p>}
          </Panel>

          {inviteApi ? <InvitePanel api={inviteApi} deskName={info?.name ?? copy.invitesDeskFallback} from={desk.live?.me.name ?? desk.actor.name} /> : null}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <YouPanel role={info?.role === "owner" ? c.owner : info ? c.member : null} />
          <Panel title={c.aiTitle} icon={ShieldCheck} id="ai">
            <p className="text-sm font-semibold text-ink">{c.readers}</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {desk.readers.map((r) => <li key={r}><Chip tone={r === "local" ? "neutral" : "ok"}>{READER_NAMES[r]}</Chip></li>)}
            </ul>
            {readers.length === 0 ? <p className="mt-2 text-sm text-muted">{c.readerNone}</p> : null}
            <ul className="mt-4 flex flex-col gap-2.5">
              {c.rules.map((r) => (
                <li key={r} className="grid grid-cols-[18px_minmax(0,1fr)] gap-2.5 text-ink-body">
                  <Check size={18} aria-hidden className="mt-0.5 text-ok" />{r}
                </li>
              ))}
            </ul>
            <p className="mt-4 rounded-lg border border-line bg-stone px-3 py-2 text-sm text-muted">{c.shareable(desk.shareable, visible)}</p>
          </Panel>

          <InsightsPanel />

          <AiActivity />

        </div>
      </div>
    </>
  );
}

/** R24: the signed-in person's own name. Saving shows an Undo; a name that means a teammate is refused with a reason. */
function YouPanel({ role }: { role: string | null }) {
  const desk = useDesk();
  const current = desk.live?.me.name ?? "";
  const [v, setV] = useState(current);
  const [err, setErr] = useState<string | null>(null);
  // Follow the saved name (an Undo puts the old one back) unless the person is mid edit.
  const [seen, setSeen] = useState(current);
  if (seen !== current) { setSeen(current); setV(current); }
  const busy = desk.pending.has("my-name");
  const clean = cleanDisplayName(v);
  const save = async () => {
    setErr(null);
    const r = await desk.setMyName(v);
    if (r === "taken") setErr(nc.taken); else if (r === "bad") setErr(nc.bad); else if (r === "failed") setErr(nc.failed);
  };
  return (
    <Panel title={nc.yourTitle} icon={UserRound} id="session">
      {desk.live ? (
        <>
          <div className="flex items-center gap-3">
            <Avatar name={current} image={desk.meImage} size={44} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-ink" data-testid="my-name">{current}</p>
              {role ? <p className="text-sm text-muted">{nc.role(role)}</p> : null}
            </div>
          </div>
          <form className="mt-4 grid gap-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <Field label={nc.yourName} hint={err ? <span role="alert" className="font-semibold text-danger">{err}</span> : nc.yourNameHint}>
              <input className={fieldClass} value={v} maxLength={80} autoComplete="name" onChange={(e) => { setV(e.target.value); setErr(null); }} aria-invalid={err ? true : undefined} />
            </Field>
            <div><Button type="submit" variant="primary" icon={Check} disabled={busy || !clean || clean === current}>{nc.save}</Button></div>
          </form>
        </>
      ) : <p className="text-ink-body">{c.guestSession} {nc.guest}</p>}
    </Panel>
  );
}
