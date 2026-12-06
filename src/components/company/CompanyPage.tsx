"use client";

// Company settings (F1 part 2): desks, people, invite links and your other companies. Every action is checked on the server
// (convex/accounts.ts); owners and admins see the add and invite controls, members see the lists.
import { useCallback, useEffect, useState } from "react";
import { Building2, LayoutGrid, Link2, Users } from "lucide-react";
import { useDesk, type AccountInvite } from "@/components/desk/DeskProvider";
import { Button, Empty, PageHeader, Panel, Row, Rows, fieldClass, selectClass } from "@/ui/kit";
import { errorCode } from "@/lib/data/convex";
import { companies as cc } from "@/ui/copy/companies";

const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export default function CompanyPage() {
  const desk = useDesk();
  const co = desk.live?.company;
  const p = cc.page;
  const [people, setPeople] = useState<{ userId: string; name: string; role: string }[] | null>(null);
  const [invites, setInvites] = useState<AccountInvite[] | null>(null);
  const [deskName, setDeskName] = useState("");
  const [deskMsg, setDeskMsg] = useState<string | null>(null);
  const [inviteDesk, setInviteDesk] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [link, setLink] = useState<string | null>(null);
  const [inviteMsg, setInviteMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [newCo, setNewCo] = useState("");
  const [newCoDesk, setNewCoDesk] = useState<string>(cc.onboarding.deskDefault);
  const [busy, setBusy] = useState(false);
  const canManage = co?.role === "owner" || co?.role === "admin";
  const pickedDesk = inviteDesk || co?.desks[0]?.id || "";

  const refresh = useCallback(() => {
    if (!co) return;
    void co.people().then(setPeople).catch(() => setPeople([]));
    if (co.role === "owner" || co.role === "admin") void co.invites().then(setInvites).catch(() => setInvites([]));
  }, [co]);
  useEffect(() => { refresh(); }, [refresh]);

  if (!co) {
    return (
      <div className="mx-auto w-full max-w-[1000px] px-[max(4vw,16px)] py-8">
        <PageHeader title={p.title} />
        <Empty>{p.notCompany}</Empty>
      </div>
    );
  }

  const addDesk = async () => {
    if (!deskName.trim() || busy) return;
    setBusy(true); setDeskMsg(null);
    try { await co.createDesk(deskName); setDeskName(""); } catch (e) { setDeskMsg(errorCode(e) === "RateLimited" ? p.deskLimit : p.deskFailed); } finally { setBusy(false); }
  };
  const makeLink = async () => {
    if (!pickedDesk || busy) return;
    setBusy(true); setInviteMsg(null); setCopied(false);
    try { setLink(await co.createInvite(pickedDesk, inviteRole)); refresh(); } catch (e) { setInviteMsg(errorCode(e) === "RateLimited" ? p.inviteLimit : p.inviteFailed); } finally { setBusy(false); }
  };
  const copyLink = async () => { if (!link) return; try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* the link stays selectable */ } };
  const revoke = async (id: string) => { await co.revokeInvite(id).catch(() => undefined); refresh(); };
  const startAnother = async () => {
    if (!newCo.trim() || !newCoDesk.trim() || busy) return;
    setBusy(true);
    try { await co.createAccount(newCo, newCoDesk, "us"); } catch { setBusy(false); }
  };

  return (
    <div className="mx-auto grid w-full max-w-[1000px] gap-5 px-[max(4vw,16px)] py-8" data-testid="company-page">
      <PageHeader title={p.title} subtitle={p.subtitle(co.accountName)} />

      <Panel title={p.desks} icon={LayoutGrid} id="company-desks">
        <p className="mb-3 text-sm text-muted">{p.desksHint}</p>
        <Rows label={p.desks}>
          {co.desks.map((d) => (
            <Row key={d.id} title={d.name} meta={p.roles[d.role]}
              actions={d.id === desk.live?.workspaceId ? <span className="text-sm font-semibold text-laurel-ink">{p.current}</span> : <Button onClick={() => co.switchDesk(d.id)} data-testid={`open-desk-${d.name}`}>{p.open}</Button>} />
          ))}
        </Rows>
        {canManage ? (
          <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void addDesk(); }}>
            <label className="grid min-w-0 flex-1 basis-60 gap-1 text-sm font-medium text-muted">{p.newDesk}
              <input className={fieldClass} value={deskName} onChange={(e) => setDeskName(e.target.value)} maxLength={80} data-testid="new-desk-name" />
            </label>
            <Button type="submit" variant="primary" disabled={!deskName.trim() || busy} data-testid="add-desk">{p.addDesk}</Button>
            {deskMsg ? <p role="alert" className="w-full text-sm text-warn">{deskMsg}</p> : null}
          </form>
        ) : <p className="mt-3 text-xs text-muted">{p.onlyAdmins}</p>}
      </Panel>

      <Panel title={p.people} icon={Users} id="company-people">
        <p className="mb-3 text-sm text-muted">{p.peopleHint}</p>
        {people === null ? <p className="text-sm text-muted">{p.loading}</p> : (
          <Rows label={p.people}>
            {people.map((m) => <Row key={m.userId} title={m.name} meta={p.roles[m.role]} />)}
          </Rows>
        )}
      </Panel>

      {canManage ? (
        <Panel title={p.invite} icon={Link2} id="company-invite">
          <p className="mb-3 text-sm text-muted">{p.inviteHint}</p>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void makeLink(); }}>
            <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm font-medium text-muted">{p.inviteDesk}
              <select className={selectClass} value={pickedDesk} onChange={(e) => setInviteDesk(e.target.value)} data-testid="invite-desk">
                {co.desks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm font-medium text-muted">{p.inviteRole}
              <select className={selectClass} value={inviteRole} onChange={(e) => setInviteRole(e.target.value as "member" | "admin")} data-testid="invite-role">
                <option value="member">{p.inviteRoles.member}</option>
                {co.role === "owner" ? <option value="admin">{p.inviteRoles.admin}</option> : null}
              </select>
            </label>
            <Button type="submit" variant="primary" disabled={!pickedDesk || busy} data-testid="make-invite">{p.makeLink}</Button>
          </form>
          {inviteMsg ? <p role="alert" className="mt-2 text-sm text-warn">{inviteMsg}</p> : null}
          {link ? (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 flex-1 basis-72 gap-1 text-sm font-medium text-muted">{p.link}
                <input className={fieldClass} readOnly value={link} onFocus={(e) => e.currentTarget.select()} data-testid="invite-link" />
              </label>
              <Button onClick={() => void copyLink()} data-testid="copy-invite">{copied ? p.copied : p.copy}</Button>
            </div>
          ) : null}
          <h3 className="mt-5 mb-2 text-sm font-semibold text-ink">{p.openInvites}</h3>
          {invites && invites.length ? (
            <Rows label={p.openInvites}>
              {invites.map((i) => (
                <Row key={i.id} title={`${i.deskName}, ${p.roles[i.role]}`} meta={p.expires(day(i.expiresAt))}
                  actions={<Button onClick={() => void revoke(i.id)} data-testid="revoke-invite">{p.revoke}</Button>} />
              ))}
            </Rows>
          ) : <p className="text-sm text-muted">{p.noInvites}</p>}
        </Panel>
      ) : null}

      <Panel title={p.yours} icon={Building2} id="company-yours">
        <Rows label={p.yours}>
          {co.accounts.map((a) => (
            <Row key={a.id} title={a.name} meta={`${p.roles[a.role]}, ${cc.onboarding.regions[a.region]}`}
              actions={a.id === co.accountId ? <span className="text-sm font-semibold text-laurel-ink">{p.current}</span> : <Button onClick={() => co.switchAccount(a.id)}>{p.switchTo}</Button>} />
          ))}
        </Rows>
        <form className="mt-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void startAnother(); }}>
          <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm font-medium text-muted">{p.anotherName}
            <input className={fieldClass} value={newCo} onChange={(e) => setNewCo(e.target.value)} maxLength={80} data-testid="another-company" />
          </label>
          <label className="grid min-w-0 flex-1 basis-48 gap-1 text-sm font-medium text-muted">{p.anotherDesk}
            <input className={fieldClass} value={newCoDesk} onChange={(e) => setNewCoDesk(e.target.value)} maxLength={80} />
          </label>
          <Button type="submit" disabled={!newCo.trim() || busy}>{p.another}</Button>
        </form>
      </Panel>
    </div>
  );
}
