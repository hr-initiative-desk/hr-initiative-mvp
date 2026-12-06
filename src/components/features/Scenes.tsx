"use client";

// The short scenes the Features page plays, one per feature. Each draws step `s` of its feature's captions. Most build
// up step by step; a few turn to a second view part way (the dial's heat map, the MCP dry run, Intake after the room).
// Made up data only; the player puts a Sample badge on every stage. The scenes are pictures: the captions beside them
// carry the meaning for screen readers. Items that mount already visible rise in with .ft-rise (a keyframe), since a
// transition only runs on a change after mount.
import type { ReactNode } from "react";
import { Bell, CalendarDays, Check, Copy, Download, FileText, Hash, Lock, Mail, Mic, Send, Sparkles, Volume2, Wrench } from "lucide-react";
import { Sprig } from "@/components/desk/Sprig";
import { features as f, type FeatureId } from "@/ui/copy/features";

const S = f.scene;

/** Shown from step k on. */
function On({ s, k, children, className = "", as: Tag = "div" }: { s: number; k: number; children: ReactNode; className?: string; as?: "div" | "li" | "span" | "p" }) {
  return <Tag className={`ft-in ${className}`} data-on={s >= k ? "" : undefined}>{children}</Tag>;
}

function Dial({ s }: { s: number }) {
  const level = Math.min(s, 2);
  return (
    <div className="ft-sc ft-dial">
      <div className="ft-levels" data-level={level}>
        {S.dial.levels.map((l, i) => <span key={l} data-on={i === level ? "" : undefined}>{l}</span>)}
      </div>
      {s < 3 ? (
        <div className="ft-pane">
          <div className="ft-card" data-state={s === 2 ? "landing" : undefined}>
            <b>{S.dial.card}</b>
            <div className="ft-meta">
              <span className="ft-chip">{s >= 1 ? <><i className="ft-ai" />{S.dial.owner}<em>{S.dial.filled}</em></> : S.dial.blank}</span>
              <span className="ft-chip">{S.dial.due}</span>
            </div>
            {s < 2 ? <p className="ft-wait">{S.dial.waiting}</p> : (
              <div className="ft-hold">
                <span className="ft-bar"><i /></span>
                <span className="ft-stop">{S.dial.stop}</span>
                <span className="ft-landed"><Check size={14} aria-hidden />{S.dial.landed}</span>
              </div>
            )}
          </div>
          {s === 2 ? <p className="ft-warn">{S.dial.warn}</p> : null}
        </div>
      ) : (
        <ul className="ft-bands">
          {S.dial.bands.map((b, i) => (
            <li key={b.name} className="ft-rise" data-band={i} style={{ animationDelay: `${i * 120}ms` }}>
              <b>{b.name}</b><span>{b.body}</span><em>{b.at}</em>
            </li>
          ))}
        </ul>
      )}
      <div className="ft-sprig"><Sprig size={44} mood={s === 2 ? "talking" : "idle"} step={s} /><p>{S.dial.sprig[s]}</p></div>
    </div>
  );
}

function Mcp({ s }: { s: number }) {
  const m = S.mcp;
  const first = s < 3;
  return (
    <div className="ft-sc ft-chat">
      <div className="ft-chathead"><Sparkles size={14} aria-hidden />{m.app}</div>
      {first ? (
        <>
          <On s={s} k={0} className="ft-me">{m.ask}</On>
          <On s={s} k={1} className="ft-tool"><Wrench size={13} aria-hidden />{m.tool}</On>
          <On s={s} k={2} className="ft-bot">
            {m.answer.map((a, i) => <p key={a} className={i === 3 ? "ft-quote" : undefined}>{a}</p>)}
            <p className="ft-seal"><Lock size={12} aria-hidden />{m.sealed}</p>
          </On>
        </>
      ) : (
        <>
          <On s={s} k={3} className="ft-me">{m.ask2}</On>
          <On s={s} k={3} className="ft-tool"><Wrench size={13} aria-hidden />{m.tool2}</On>
          <On s={s} k={3} className="ft-bot">
            {m.dry.map((a, i) => <p key={a} className={i ? "ft-li" : undefined}>{a}</p>)}
          </On>
          <On s={s} k={4} className="ft-bot ft-ok"><p>{m.waits}</p></On>
        </>
      )}
    </div>
  );
}

function Sources({ s }: { s: number }) {
  const m = S.sources;
  const fits = ["hr", "hr", "maybe", "not"] as const;
  return (
    <div className="ft-sc ft-sources">
      <p className="ft-head">{m.head}</p>
      <ul>
        {m.meetings.map((x, i) => {
          const fit = fits[i];
          return (
            <li key={x.title} className="ft-row" data-fit={s >= 1 ? fit : undefined} data-read={s >= 2 && fit === "hr" ? "" : undefined}>
              <span className="ft-src">{x.from}</span>
              <b>{x.title}</b>
              <On s={s} k={1} as="span" className="ft-fit">{m.fit[fit]}</On>
              <On s={s} k={2} as="span" className="ft-act">{fit === "hr" ? <><Check size={13} aria-hidden />{m.read}</> : m.pick}</On>
            </li>
          );
        })}
      </ul>
      <On s={s} k={3} className="ft-banner">{m.proposals}</On>
    </div>
  );
}

function Agent({ s }: { s: number }) {
  const m = S.agent;
  return (
    <div className="ft-sc ft-agent">
      <div className="ft-box"><Mic size={15} aria-hidden /><span>{s < 2 ? m.ask : m.job}</span><small>{m.voice}</small></div>
      {s < 2 ? (
        <On s={s} k={1} className="ft-bot">
          <p>{m.answer}</p>
          <p className="ft-speak"><Volume2 size={13} aria-hidden />{m.speaking}<span className="ft-wave" aria-hidden><i /><i /><i /><i /></span></p>
        </On>
      ) : (
        <div className="ft-pane">
          <ul className="ft-cards">
            {m.steps.map((x, i) => (
              <li key={x} className="ft-card ft-rise" data-state={s >= 3 ? "landed" : undefined} style={{ animationDelay: `${i * 160}ms` }}>
                <b>{x}</b>
                <span className="ft-tag">{s >= 3 ? <><Check size={12} aria-hidden />{m.done}</> : m.approve}</span>
              </li>
            ))}
          </ul>
          <div className="ft-meta">
            <span className="ft-btn" data-on={s >= 3 ? "" : undefined}>{m.approveAll}</span>
            {s >= 3 ? <span className="ft-chip">{m.undoAll}</span> : null}
          </div>
          <div className="ft-draft ft-rise" style={{ animationDelay: "380ms" }}>
            <small><Mail size={12} aria-hidden />{m.draftHead}</small>
            <p>{m.draft}</p>
            <span className="ft-chip ft-chip-dark"><Copy size={12} aria-hidden />{m.copyDraft}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Followups({ s }: { s: number }) {
  const m = S.followups;
  return (
    <div className="ft-sc ft-fu">
      <div className="ft-card" data-state="late"><b>{m.card}</b><span className="ft-tag">{m.late}</span></div>
      <div className="ft-draft">
        <small><Mail size={12} aria-hidden />{m.to}</small>
        <p>{m.draft}</p>
        <On s={s} k={1} className="ft-meta">
          {m.tones.map((t, i) => <span key={t} className="ft-chip" data-pick={i === 0 ? "" : undefined}>{t}</span>)}
          {m.ways.map((t, i) => <span key={t} className="ft-chip" data-pick={i === 0 ? "" : undefined}>{t}</span>)}
        </On>
      </div>
      {s >= 2 ? <span className="ft-send" data-on={s === 2 ? "" : undefined} data-done={s >= 3 ? "" : undefined}><Check size={14} aria-hidden />{s >= 3 ? m.approved : m.approveAll}</span> : null}
      {s >= 3 ? (
        <div className="ft-pane ft-rise">
          <p className="ft-head">{m.ready}</p>
          <div className="ft-meta"><span className="ft-btn" data-on=""><Copy size={13} aria-hidden />{m.copyBtn}</span><span className="ft-chip"><Mail size={12} aria-hidden />{m.mail}</span></div>
          <p className="ft-never">{m.never}</p>
        </div>
      ) : null}
    </div>
  );
}

function Room({ s }: { s: number }) {
  const m = S.room;
  return (
    <div className="ft-sc ft-room">
      {s < 2 ? (
        <>
          <ul className="ft-lines">
            {m.lines.map((l, i) => (
              <li key={l.who} className="ft-rise" style={{ animationDelay: `${i * 500}ms` }}>
                <span className="ft-who"><Mic size={12} aria-hidden />{l.who}</span>{l.text}
              </li>
            ))}
          </ul>
          <span className="ft-send" data-on={s >= 1 ? "" : undefined}><Send size={14} aria-hidden />{m.send}</span>
        </>
      ) : (
        <div className="ft-pane">
          <p className="ft-head">{m.intake}</p>
          <div className="ft-meta">
            <span className="ft-chip"><i className="ft-ai" />{m.titleLabel}: {m.title}</span>
            <span className="ft-chip"><i className="ft-ai" />{m.projectLabel}: {m.project}</span>
          </div>
          <ul className="ft-cards">
            {m.cards.map((c) => (
              <li key={c.title} className="ft-card" data-state={s >= 3 ? (c.lands ? "landed" : "waits") : undefined}>
                <b>{c.title}</b><span>{c.meta}</span>
                <On s={s} k={3} as="span" className="ft-tag">{c.lands ? m.landed : m.waits}</On>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Brief({ s }: { s: number }) {
  const m = S.brief;
  return (
    <div className="ft-sc ft-brief">
      <div className="ft-clock"><CalendarDays size={14} aria-hidden />{m.time}</div>
      <On s={s} k={1} className="ft-slack">
        <div className="ft-slackhead"><Hash size={14} aria-hidden />{m.channel.replace("#", "")}</div>
        <div className="ft-post">
          <span className="ft-ava" aria-hidden>{m.ava}</span>
          <div>
            <p className="ft-by"><b>{m.bot}</b><span>{m.app}</span><small>{m.at}</small></p>
            <p className="ft-ph">{m.head}</p>
            <div className="ft-meta">{m.counts.map((c) => <span key={c} className="ft-chip">{c}</span>)}</div>
            <p className="ft-li">{m.line}</p>
            {s >= 3 ? <p className="ft-held">{m.held}</p> : null}
            <span className="ft-btn">{m.open}</span>
          </div>
        </div>
      </On>
      <On s={s} k={2} className="ft-mail">
        <Mail size={16} aria-hidden />
        <div><p><b>{m.mailFrom}</b></p><p>{m.mailSubject}</p><small>{m.mailBody}</small></div>
      </On>
      <On s={s} k={3} className="ft-banner"><Lock size={13} aria-hidden />{m.sealed}</On>
    </div>
  );
}

function Roi({ s }: { s: number }) {
  const m = S.roi;
  return (
    <div className="ft-sc ft-roi">
      <div className="ft-head">{f.list.find((x) => x.id === "roi")?.kicker}</div>
      <table>
        <tbody>
          {m.jobs.map((j) => (
            <tr key={j.job}><td>{j.job}</td><td>{j.model}</td><td>{j.calls}</td><td>{j.tokens}</td><td><On s={s} k={1} as="span">{j.cost}</On></td></tr>
          ))}
        </tbody>
      </table>
      <On s={s} k={1} className="ft-total"><span>{m.total}</span><b>{m.totalValue}</b><span>{m.perCard}</span><b>{m.perCardValue}</b></On>
      {s >= 2 ? (
        <div className="ft-saved ft-rise">
          <span>{m.savedHead}</span><b>{m.saved}</b><small>{m.formula}</small>
        </div>
      ) : null}
      {s >= 3 ? (
        <>
          <ul className="ft-tiles">{m.tiles.map((t, i) => <li key={t.label} className="ft-rise" style={{ animationDelay: `${i * 120}ms` }}><b>{t.value}</b><span>{t.label}</span></li>)}</ul>
          <p className="ft-never">{m.never}</p>
        </>
      ) : null}
    </div>
  );
}

function Documents({ s }: { s: number }) {
  const m = S.documents;
  return (
    <div className="ft-sc ft-docs">
      <div className="ft-card ft-doccard">
        <b>{m.card}</b>
        <p className="ft-head">{m.offer}</p>
        <ul className="ft-meta">{m.kinds.map((k, i) => <li key={k} className="ft-chip" data-pick={s >= 1 && i === 0 ? "" : undefined}><FileText size={12} aria-hidden />{k}</li>)}</ul>
      </div>
      <On s={s} k={1} className="ft-page">
        <p className="ft-dt">{m.docTitle}</p>
        <table className="ft-facts"><tbody>{m.facts.map((x) => <tr key={x.k}><td>{x.k}</td><td data-fill={s >= 2 ? "" : undefined}>{x.v}</td></tr>)}</tbody></table>
        {m.sections.map((x, i) => <p key={x} className="ft-sec" data-typed={s >= 2 && i === 2 ? "" : undefined}>{x}</p>)}
        <On s={s} k={2} as="p" className="ft-key"><i className="ft-ai" />{m.filled}<i className="ft-ty" />{m.typed}</On>
        <small className="ft-pg">{m.page}</small>
      </On>
      <On s={s} k={3} as="span" className="ft-dl"><Download size={14} aria-hidden />{m.download}</On>
    </div>
  );
}

function Desktop({ s }: { s: number }) {
  const m = S.desktop;
  return (
    <div className="ft-sc ft-desk">
      <div className="ft-apps" aria-hidden><span>{m.other}</span><i /><i /><i /></div>
      {s === 0 ? <span className="ft-send" data-on=""><Sparkles size={14} aria-hidden />{m.pop}</span> : null}
      <On s={s} k={1} className="ft-float" >
        <div className="ft-floathead"><span className="ft-pin">{m.float}</span></div>
        <Sprig size={56} mood={s >= 3 ? "talking" : "idle"} step={s} />
        <On s={s} k={2} as="span" className="ft-chip ft-need">{m.read}</On>
        {s >= 3 ? (
          <div className="ft-note ft-rise">
            <small>{m.note}</small>
            <p>{m.noteText}</p>
            <span className="ft-tag"><Check size={12} aria-hidden />{m.sent}</span>
          </div>
        ) : null}
      </On>
    </div>
  );
}

function Reminders({ s }: { s: number }) {
  const m = S.reminders;
  return (
    <div className="ft-sc ft-rem">
      {s === 0 ? (
        <div className="ft-card">
          <b>{m.items[0].title}</b>
          <p className="ft-head">{m.remind}</p>
          <ul className="ft-meta">{m.options.map((o, i) => <li key={o} className="ft-chip" data-pick={i === 0 ? "" : undefined}>{o}</li>)}</ul>
        </div>
      ) : (
        <div className="ft-pane">
          <div className="ft-bell"><Bell size={18} aria-hidden /><b>{m.bell}</b><span>{m.count}</span></div>
          <ul className="ft-cards">
            {m.items.map((x, i) => <li key={x.title} className="ft-card ft-rise" style={{ animationDelay: `${i * 150}ms` }}><b>{x.title}</b><span>{x.when}</span></li>)}
          </ul>
          <On s={s} k={2} className="ft-ics">
            <span className="ft-dl"><Download size={14} aria-hidden />{m.mine}</span>
            <div className="ft-cal" aria-hidden>
              <small>{m.cal}</small>
              <div>{Array.from({ length: 14 }, (_, i) => <i key={i} data-due={i === 4 || i === 5 ? "" : undefined} />)}</div>
            </div>
          </On>
        </div>
      )}
    </div>
  );
}

const SCENES: Record<FeatureId, (p: { s: number }) => ReactNode> = {
  dial: Dial, mcp: Mcp, sources: Sources, agent: Agent, room: Room, brief: Brief, roi: Roi, followups: Followups, documents: Documents, desktop: Desktop, reminders: Reminders,
};

export function Scene({ id, step }: { id: FeatureId; step: number }) {
  const Draw = SCENES[id];
  return <Draw s={step} />;
}
