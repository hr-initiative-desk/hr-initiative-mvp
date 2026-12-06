"use client";

// Settings and admin, in sections: a nav on the left (a scrolling row on phones) and one section at a time, so nothing
// needs an endless scroll. The URL hash names the section (#usage), and a hash naming any element inside a section
// (#ai-activity-title, from the command palette) opens that section and scrolls to it.
// Guests see the server-backed controls as a read-only preview with fictional sample rows (src/lib/settings/preview.ts).
// Every owner action is checked on the server (convex/demo.ts, convex/admin.ts); this page only shows the controls.
import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArrowRight, Check, Coins, Eye, Gauge, LayoutGrid, Lock, Plug, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, UserRound, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useDesk, type DeskInfo, type DeskPerson } from "@/components/desk/DeskProvider";
import { Button, Chip, Empty, Field, PageHeader, Panel, Row, Rows, RunProgress, fieldClass } from "@/ui/kit";
import { Conflict } from "@/lib/data/types";
import MeetingSources from "@/components/desk/MeetingSources";
import AreasPanel from "@/components/desk/AreasPanel";
import AiActivity from "@/components/desk/AiActivity";
import InsightsPanel from "@/components/desk/InsightsPanel";
import ConnectApps from "@/components/desk/ConnectApps";
import GoogleCalendarSettings from "@/components/desk/GoogleCalendarSettings";
import BriefEmailPanel from "@/components/desk/BriefEmailPanel";
import BriefSlackPanel from "@/components/desk/BriefSlackPanel";
import InvitePanel from "@/components/desk/InvitePanel";
import UsagePanel from "@/components/desk/UsagePanel";
import ModelPicker from "@/components/desk/ModelPicker";
import { AgenticDial } from "@/components/desk/AgenticDial";
import { useAgentic } from "@/components/desk/useAgentic";
import { useAiLog } from "@/components/desk/aiLog";
import { useSync } from "@/components/desk/MeetingSync";
import { LEVELS } from "@/lib/agentic/level";
import { computeTokenomics, money, sampleLog } from "@/lib/ai/tokenomics";
import { CompanyPanel } from "@/components/desk/Company";
import { previewBriefMail, previewBriefSlack, previewConnect } from "@/lib/settings/preview";
import { agentic } from "@/ui/copy/agentic";
import { settingsHub as h } from "@/ui/copy/settingsHub";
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

const SECTIONS = ["overview", "ai", "usage", "insights", "connections", "team", "demo"] as const;
type Section = (typeof SECTIONS)[number];
const ICONS: Record<Section, LucideIcon> = { overview: LayoutGrid, ai: ShieldCheck, usage: Coins, insights: Gauge, connections: Plug, team: Users, demo: Sparkles };
const isSection = (v: string): v is Section => (SECTIONS as readonly string[]).includes(v);

/** Which section a hash opens: a section key, or the section holding the element the hash names. */
function sectionFor(hash: string): Section | null {
  const id = decodeURIComponent(hash.replace(/^#/, ""));
  if (!id) return null;
  if (isSection(id)) return id;
  const el = document.getElementById(id)?.closest<HTMLElement>("[data-section]");
  const key = el?.dataset.section ?? "";
  return isSection(key) ? key : null;
}

/** The read-only frame for a guest: says it is a preview, and disables every control inside it. */
function ReadOnly({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4" data-testid="settings-preview">
      <div className="flex flex-wrap items-start gap-3 rounded-xl border border-ai-mark bg-ai px-4 py-3 text-ai-ink">
        <Eye size={18} aria-hidden className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 font-semibold">{h.preview.title}<Chip tone="neutral">{h.preview.chip}</Chip></p>
          <p className="mt-0.5 text-sm">{h.preview.body}</p>
        </div>
      </div>
      <fieldset disabled aria-label={h.preview.title} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">{children}</fieldset>
    </div>
  );
}

function Glance({ icon: Icon, title, line, onOpen, chip }: { icon: LucideIcon; title: string; line: string; onOpen: () => void; chip?: React.ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onOpen}
        className="group flex h-full w-full cursor-pointer flex-col gap-2 rounded-xl border border-line bg-raised px-4 py-3.5 text-left shadow-1 transition-colors duration-150 hover:border-line-strong hover:bg-stone active:bg-stone-2">
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-line bg-stone text-ink-body transition-colors duration-150 group-hover:bg-raised" aria-hidden><Icon size={18} /></span>
          <span className="min-w-0 flex-1 font-semibold break-words text-ink">{title}</span>
          {chip}
        </span>
        <span className="text-sm text-ink-body">{line}</span>
        <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-laurel-ink">{h.open}<ArrowRight size={14} aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none" /></span>
      </button>
    </li>
  );
}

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
  const guest = desk.mode === "guest";

  // Section state follows the URL hash, so a link or the command palette can open any section.
  const [section, setSection] = useState<Section>("overview");
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const apply = (scroll: boolean) => {
      const hash = window.location.hash;
      const s = sectionFor(hash);
      if (!s) return;
      setSection(s);
      const id = decodeURIComponent(hash.slice(1));
      if (scroll && !isSection(id)) setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start" }), 80);
    };
    queueMicrotask(() => apply(true));
    const onHash = () => apply(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  // On phones the nav is a scrolling row: keep the open section's pill in view.
  useEffect(() => {
    document.querySelector<HTMLElement>(`[data-testid="settings-nav"] [aria-current="location"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [section]);
  const go = (s: Section) => {
    setSection(s);
    try { window.history.replaceState(null, "", `#${s}`); } catch { /* sandboxed */ }
    requestAnimationFrame(() => {
      const top = contentRef.current;
      if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: "start" });
      document.getElementById(`section-${s}`)?.focus({ preventScroll: true });
    });
  };

  // Overview numbers: all from data this page already has.
  const { level } = useAgentic();
  const log = useAiLog(desk.aiScope);
  const sync = useSync();
  // The clock is read after mount: the page is prerendered, and a build-time date would be wrong anyway.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => { queueMicrotask(() => setNow(new Date())); }, [log]);
  const spend = useMemo(() => {
    if (!now) return { real: false, text: "" };
    const real = log.some((e) => e.usage?.length);
    const t = computeTokenomics(real ? log : sampleLog(now), { now, window: 30 });
    return { real, text: h.glance.spend(money(t.total.cost), t.total.calls) };
  }, [log, now]);
  const connected = sync.sources.filter((s) => s.mode !== "off").length;

  const head = (s: Section) => (
    <header className="mb-1">
      <h2 id={`section-${s}`} tabIndex={-1} className="flex items-center gap-2.5 font-display text-2xl font-bold text-ink outline-none">
        {(() => { const I = ICONS[s]; return <I size={20} aria-hidden className="text-laurel" />; })()}{h.sections[s].label}
      </h2>
      <p className="mt-1 text-muted">{h.sections[s].blurb}</p>
    </header>
  );
  const pane = (s: Section, children: React.ReactNode) => (
    <div data-section={s} hidden={section !== s} className="flex min-w-0 flex-col gap-5" role="region" aria-labelledby={`section-${s}`}>
      {head(s)}
      {children}
    </div>
  );

  return (
    <>
      <PageHeader title={c.title} subtitle={c.subtitle} />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[232px_minmax(0,1fr)] xl:gap-8">
        <nav aria-label={h.navLabel} className="min-w-0 xl:sticky xl:top-16 xl:self-start">
          <ul className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0 xl:pb-0" data-testid="settings-nav">
            {SECTIONS.map((s) => {
              const Icon = ICONS[s];
              const on = section === s;
              return (
                <li key={s} className="shrink-0">
                  <a href={`#${s}`} aria-current={on ? "location" : undefined} onClick={(e) => { e.preventDefault(); go(s); }}
                    className={`flex min-h-10 items-center gap-2.5 whitespace-nowrap rounded-lg border px-3 text-[0.9375rem] font-semibold no-underline transition-colors duration-150 ${on ? "border-laurel bg-laurel-soft text-laurel-ink" : "border-transparent text-ink-body hover:border-line hover:bg-raised active:bg-stone-2"}`}>
                    <Icon size={18} aria-hidden className={on ? "text-laurel-ink" : "text-muted"} />{h.sections[s].label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div ref={contentRef} className="min-w-0 scroll-mt-20">
          {pane("overview", (
            <>
            <div className="mb-4"><CompanyPanel /></div>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3" data-testid="settings-overview">
              <Glance icon={ShieldCheck} title={h.sections.ai.label} line={`${h.glance.readers(readers.length)}. ${h.glance.level(agentic.levels[level].name)}.`} onOpen={() => go("ai")} />
              <Glance icon={Coins} title={h.sections.usage.label} line={spend.real ? spend.text : h.glance.spendSample} onOpen={() => go("usage")} chip={spend.real ? undefined : <Chip tone="laurel">{h.usage.sample}</Chip>} />
              <Glance icon={Gauge} title={h.sections.insights.label} line={h.glance.insights(visible)} onOpen={() => go("insights")} />
              <Glance icon={Plug} title={h.sections.connections.label} line={guest ? `${h.glance.connections(connected)}. ${h.glance.connectionsGuest}.` : h.glance.connections(connected)} onOpen={() => go("connections")} chip={guest ? <Chip>{h.preview.chip}</Chip> : undefined} />
              <Glance icon={Users} title={h.sections.team.label} line={admin ? h.glance.team(people.length || 1) : h.glance.teamGuest} onOpen={() => go("team")} />
              <Glance icon={Sparkles} title={h.sections.demo.label} line={h.glance.demo(visible)} onOpen={() => go("demo")} />
            </ul>
            </>
          ))}

          {pane("ai", (
            <>
            <Panel title={c.aiTitle} icon={ShieldCheck} id="ai-rules">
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
              <Panel title={h.levelsTitle} icon={SlidersHorizontal} id="ai-levels">
                <AgenticDial />
                <ul className="mt-4 flex flex-col gap-2" data-testid="settings-levels">
                  {LEVELS.map((l) => (
                    <li key={l} className={`rounded-lg border px-3 py-2 text-sm transition-colors duration-150 ${l === level ? "border-ai-mark bg-ai text-ai-ink" : "border-line bg-raised text-ink-body"}`}>
                      <span className="font-semibold">{agentic.levels[l].name}</span>{l === level ? <Chip tone="ok" className="ml-2">{h.levelOn}</Chip> : null}
                      <span className="block">{agentic.levels[l].hint}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-muted">{h.levelsNote}</p>
              </Panel>
              <ModelPicker guest={guest} />
              <AiActivity />
            </>
          ))}

          {pane("usage", <UsagePanel />)}

          {pane("insights", <InsightsPanel />)}

          {pane("connections", (
            <>
              <MeetingSources />
              <GoogleCalendarSettings />
              {guest ? (
                <ReadOnly>
                  <ConnectApps api={previewConnect} />
                  <BriefEmailPanel deskName={copy.invitesDeskFallback} api={previewBriefMail} />
                  <BriefSlackPanel deskName={copy.invitesDeskFallback} api={previewBriefSlack} />
                </ReadOnly>
              ) : (
                <>
                  <ConnectApps />
                  <BriefEmailPanel deskName={info?.name ?? ""} />
                  <BriefSlackPanel deskName={info?.name ?? ""} />
                </>
              )}
            </>
          ))}

          {pane("team", (
            <>
              <YouPanel role={info?.role === "owner" ? c.owner : info ? c.member : null} />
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
              <AreasPanel />
            </>
          ))}

          {pane("demo", (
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
          ))}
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
