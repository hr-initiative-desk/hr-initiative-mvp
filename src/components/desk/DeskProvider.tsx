"use client";

// One place for the desk's data and actions, shared by every page (Today, Intake, Work, People, Room).
// Guest mode runs on the local adapter (browser storage) with a "Viewing as" switch, so judges never need to sign in.
// Live mode runs on Convex as the signed-in Clerk user; the server enforces the sealed lane, the client only displays it.
import { aiHeaders } from "@/lib/ai/modelPrefs";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { canGraduate } from "@/lib/trust/ledger";
import type { Entry as AiEntry } from "@/lib/ai/activity";
import { writeAiLog } from "@/components/desk/aiLog";
import { trust as trustCopy } from "@/ui/copy/trust";
import { topicOnly } from "@/lib/sensitivity/topicOnly";
import { copy } from "@/ui/copy";
import { toast } from "@/ui/copy/toast";
import { profiles as profilesCopy } from "@/ui/copy/profiles";
import { withDemoTitles } from "@/lib/demo/titles";
import { mine as mineCopy } from "@/ui/copy/mine";
import { company as companyCopy } from "@/ui/copy/company";
import { myNames } from "@/lib/people/mine";
import { createLocalRepo } from "@/lib/data/local";
import type { InviteApi } from "@/lib/team/client";
import type { Repo } from "@/lib/data/repo";
import { loadDemo } from "@/lib/demo/load";
import { demoOffset, shiftText } from "@/lib/demo/dates";
import { localDay } from "@/lib/guide/tasks";
import { AccessDenied, Conflict, NotFound, type Goal, type Item, type ItemEvent, type ItemStatus, type Meeting, type Profile, type ProjectInfo, type StoredProposal } from "@/lib/data/types";
import { infoFor, type ProjectInfoInput } from "@/lib/data/projectInfo";
import { planDeadlines, type Plan } from "@/lib/deadlines/suggest";
import { shortDate } from "@/ui/format";
import { deadlines as dlCopy } from "@/ui/copy/deadlines";
import { DEMO_USERS, SEED_MEETING } from "@/lib/data/seed";
import type { ExtractResult } from "@/lib/ai/extract";
import type { Reader } from "@/lib/ai/select";
import { DESK_HANDOFF_KEY } from "@/lib/room/transcript";
import { arrivals, type Seen } from "@/lib/handoff/fresh";
import { handNotes, handProposal, type HandInput } from "@/lib/extraction/hand";
import { NO_PROJECT, summarize, type ProjectSummary } from "@/lib/projects/summary";
import type { BriefFilter } from "@/lib/brief/filter";
import { usageOf } from "@/lib/ai/usage";
import { readWho, saveWho, tabStore } from "@/lib/viewer/stored";
import { useRun, type RunView } from "@/ui/kit/RunProgress";
import { runs } from "@/ui/copy/progress";
import { names as namesCopy } from "@/ui/copy/names";
import { cleanDisplayName, normName } from "@/lib/people/mine";
import { errorCode } from "@/lib/data/convex";
const pbCopy = copy.projects.basics;
const cardCopy = copy.projects.card;

const DATA_KEY = "hrid-data-v1";
const META_KEY = "hrid-desk-v1";
type Meta = { workspaceId: string; shared: string[] };
export type Who = "you" | "colleague";
/** `undo` makes the notice a toast with an Undo button for that event (a move or a seal). */
/** undo: an item event to reverse (moves, seals). back: any other one-click reversal (a reject, a skipped meeting, a clear);
 *  its id keys the toast, and run puts back exactly what that one action changed. */
export type Back = { id: string; run: () => Promise<unknown> | void; lock?: string };
export type Notice = { tone: "ok" | "warn"; text: string; undo?: ItemEvent; back?: Back } | null;
export type Edits = { title?: string; ownerName?: string | null; dueDate?: string | null; hrFunction?: string };
export type Member = { userId: string; name: string };
export type MyNameResult = { name: string; previous: string | null; previousChosen: boolean; linked: string | null };
export type Ingest = { key: string; title: string; notes: string; date: string | null; signal?: AbortSignal };
export type IngestResult = { ok: true; found: number; sealed: number } | { ok: false; why: string };
/** Guests read through a shorter notes cap on /api/extract (GUEST_NOTES_MAX). */
const GUEST_INGEST_MAX = 7_900;
export type Draft = { title: string; date: string; notes: string; project: string };

/** What the live (signed-in) desk needs beyond the Repo. */
export type LiveSource = {
  repo: Repo;
  /** image: the sign-in picture (Clerk), shown on this person's own avatar chip. */
  me: { id: string; name: string; image?: string | null };
  workspaceId: string;
  listMembers(): Promise<Member[]>;
  myInvites(): Promise<{ itemId: string; from: string }[]>;
  /** R24: sets the signed-in person's own display name. Returns what Undo needs to put it back exactly. */
  setMyName?(name: string): Promise<MyNameResult>;
  /** R24 Undo: puts back the old name (and whether it was chosen) and lets go of any link the change added. */
  undoMyName?(r: MyNameResult & { previous: string }): Promise<{ name: string }>;
  /** Settings and admin (convex/demo.ts, convex/admin.ts). The server checks the owner role on every call. */
  admin?: DeskAdmin;
  /** Connect Claude or ChatGPT (convex/mcp.ts). The server checks the caller on every call. */
  connect?: DeskConnect;
  /** The weekly Monday brief email (convex/briefMail.ts). The server checks the owner role on every call. */
  briefMail?: DeskBriefMail;
  /** The weekly Monday brief in Slack (convex/briefSlack.ts). The server checks the owner role on every call. */
  briefSlack?: DeskBriefSlack;
  /** SaaS company accounts (convex/accounts.ts), only when NEXT_PUBLIC_COMPANIES is on. The server checks every call. */
  company?: DeskCompany;
};

export type AccountRole = "owner" | "admin" | "member";
export type AccountInvite = { id: string; role: "member" | "admin"; deskId: string; deskName: string; createdAt: number; expiresAt: number };
export type DeskCompany = {
  accountId: string;
  accountName: string;
  role: AccountRole;
  accounts: { id: string; name: string; region: "us" | "eu"; role: AccountRole }[];
  desks: { id: string; name: string; role: "owner" | "member" }[];
  switchDesk(deskId: string): void;
  switchAccount(accountId: string): void;
  createDesk(name: string): Promise<void>;
  createAccount(name: string, deskName: string, region: "us" | "eu"): Promise<void>;
  people(): Promise<{ userId: string; name: string; role: AccountRole }[]>;
  invites(): Promise<AccountInvite[]>;
  /** Returns the join link to share. */
  createInvite(deskId: string, role: "member" | "admin"): Promise<string>;
  revokeInvite(inviteId: string): Promise<void>;
};

export type BriefSlackLog = { id: string; kind: "scheduled" | "now" | "off"; status: "pending" | "sent" | "dry_run" | "failed" | "off"; label: string; cards: number; held: number; at: string };
export type BriefSlackSetup = { owner: false } | {
  owner: true;
  setup: { label: string; last4: string; enabled: boolean; tz: string; next: string | null } | null;
  history: BriefSlackLog[];
};
export type DeskBriefSlack = {
  get(): Promise<BriefSlackSetup>;
  save(webhook: string, label: string, tz: string, offsetMinutes: number): Promise<void>;
  turnOff(): Promise<void>;
  postNow(): Promise<{ status: "sent" | "failed"; cards: number }>;
};

export type BriefMailLog = { id: string; kind: "scheduled" | "now" | "off"; status: "pending" | "sent" | "dry_run" | "failed" | "off"; email: string; cards: number; held: number; at: string };
export type BriefMailSetup = { owner: false } | {
  owner: true; live: boolean; myEmail: string | null;
  setup: { email: string; enabled: boolean; tz: string; next: string | null } | null;
  history: BriefMailLog[];
};
export type DeskBriefMail = {
  get(): Promise<BriefMailSetup>;
  save(email: string, tz: string, offsetMinutes: number): Promise<void>;
  turnOff(): Promise<void>;
  sendNow(): Promise<{ status: "sent" | "dry_run" | "failed"; cards: number }>;
};

export type McpToken = { id: string; label: string; scope: "read" | "propose"; prefix: string; createdAt: string; lastUsedAt: string | null };
export type McpCall = { id: string; tool: string; ok: boolean; count: number; at: string; app: string };
export type DeskConnect = {
  tokens(): Promise<McpToken[]>;
  create(label: string, scope: "read" | "propose", token: string): Promise<string>;
  revoke(id: string): Promise<void>;
  calls(): Promise<McpCall[]>;
};

export type DeskInfo = { workspaceId: string; name: string; role: "owner" | "member"; generation: number };
export type DeskPerson = { userId: string; name: string; role: "owner" | "member"; you: boolean };
export type DeskAdmin = {
  currentDesk(): Promise<DeskInfo | null>;
  people(): Promise<DeskPerson[]>;
  setRole(userId: string, role: "owner" | "member"): Promise<void>;
  rename(name: string): Promise<string>;
  /** Archives this desk and opens an empty one with the same people; the app then follows the new desk. */
  reset(): Promise<void>;
  /** Invite teammates (convex/team.ts and /api/team/invites). Owners only; the server checks every call. */
  invites?: InviteApi;
};

/** randomUUID is missing outside secure contexts (plain http on a phone) and in older Safari. */
export const newKey = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

const safeStorage = () => {
  try { const t = "__hrid"; localStorage.setItem(t, t); localStorage.removeItem(t); return localStorage; } catch { return undefined; }
};

async function boot(): Promise<{ repo: Repo; meta: Meta }> {
  const storage = safeStorage();
  const repo = createLocalRepo({ storage, key: DATA_KEY });
  let meta: Meta | null = null;
  try { meta = JSON.parse(storage?.getItem(META_KEY) ?? "null"); } catch { meta = null; }
  if (meta) {
    try { await repo.listItems(DEMO_USERS.you.id, meta.workspaceId); return { repo, meta }; } catch { meta = null; }
  }
  const ws = await repo.createWorkspace(DEMO_USERS.you.id, "People team");
  await repo.addMember(DEMO_USERS.you.id, ws.id, DEMO_USERS.colleague.id);
  meta = { workspaceId: ws.id, shared: [] };
  storage?.setItem(META_KEY, JSON.stringify(meta));
  return { repo, meta };
}

export type DeskState = {
  mode: "loading" | "joining" | "guest" | "live";
  live: LiveSource | null;
  repo: Repo | null;
  workspaceId: string | null;
  actor: { id: string; name: string };
  /** Display name for greetings: the signed-in person, or null for guests. */
  personName: string | null;
  who: Who;
  setWho(w: Who): void;
  other: { id: string; name: string };
  viewerIsColleague: boolean;
  members: Member[];
  nameOf(id: string): string;

  meetings: Meeting[];
  proposals: StoredProposal[];
  items: Item[];
  history: Record<string, ItemEvent[]>;
  lastEvent: Record<string, ItemEvent | undefined>;
  shareable: number;
  /** Server-filtered list (R6): never a sealed item. The only input the Monday brief reads. */
  shareableItems: Item[];
  invited: Set<string>;
  sharedLocal: string[];
  pendingShares: { itemId: string; from?: string }[];

  draft: Draft;
  setDraft(d: Partial<Draft>): void;
  /** Every project with counts (readable items only, so a colleague never sees sealed work counted). */
  projects: ProjectSummary[];
  /** The card open in the drawer, if any (only ever a card in `items`, so only one the viewer can read). */
  openId: string | null;
  openItem(id: string | null): void;
  /** The project picked in the rail; null shows every project. */
  project: string | null;
  setProject(p: string | null): void;
  /** A Monday brief number tapped through to Work: show only the cards it counted. Null shows everything. */
  workFilter: BriefFilter | null;
  setWorkFilter(f: BriefFilter | null): void;
  loadSample(): void;
  readers: Reader[];
  reader: Reader;
  setReader(r: Reader): void;
  outage: boolean;
  setOutage(o: boolean): void;
  handOpen: boolean;
  setHandOpen(o: boolean): void;

  busy: boolean;
  pending: Set<string>;
  notice: Notice;
  say(n: Notice): void;

  /** over: values to read with instead of the draft's (the Line up run sets the title and project and reads in one go). */
  readNotes(over?: Partial<Draft>): Promise<boolean>;
  /** The Intake read's progress card (steps: read, save meeting, add proposals). Null when nothing ran recently. */
  readRun: RunView | null;
  /** Stops a read while the reader still has it (nothing saved yet). Later steps cannot be stopped half way. */
  cancelRead(): void;
  /** The demo load's progress card. */
  demoRun: RunView | null;
  /** Proposals that arrived since this viewer's first snapshot (any source), with the time each batch arrived.
   *  Intake highlights them as New until the person leaves Intake or acts on them (src/lib/handoff/fresh.ts). */
  fresh: ReadonlyMap<string, number>;
  /** Marks these arrivals as seen, so they are no longer New. */
  seeFresh(ids: readonly string[]): void;
  /** When notes from the live room were handed to the desk (ms), until Intake picks them up. */
  handoff: number | null;
  clearHandoff(): void;
  /** Where this person's AI activity log is kept (desk and person). */
  aiScope: string;
  loaded: boolean;
  logAi(e: Omit<AiEntry, "id" | "at">): void;
  /** A meeting pulled by a connected source (Granola, Tactiq): read into proposals with the same reader, net and grounding. */
  ingest(m: Ingest): Promise<IngestResult>;
  addHand(h: HandInput): Promise<boolean>;
  approve(p: StoredProposal, edits?: Edits): Promise<boolean>;
  /** Topic-only seals: approves, then unseals the new card (the creator's own unseal, written to its history). */
  approveShared(p: StoredProposal, edits?: Edits): Promise<unknown>;
  reject(p: StoredProposal): Promise<boolean>;
  /** editsFor: the owner and date a person sees on each card (AI fills included), so one press approves what is shown. */
  approveAll(editsFor?: (p: StoredProposal) => Edits | undefined): Promise<unknown>;
  /** A person's quick yes on a checked list (earned autonomy). Each card is still accepted one by one through the same rules. */
  approveMany(ps: StoredProposal[], editsFor?: (p: StoredProposal) => Edits | undefined): Promise<boolean>;
  /** Rejects every open proposal that a meeting source (Granola, Tactiq) brought in. Nothing is deleted: rejected proposals stay on record. */
  clearSourced(): Promise<unknown>;
  /** This desk's custom areas (the nine built-in ones are always there). */
  areas: string[];
  /** The viewer's role on this desk: owners create areas and can change any card's area. */
  role: "owner" | "member" | null;
  setAreas(list: string[]): Promise<boolean>;
  /** Removes one custom area, with an Undo that adds back exactly that area (cards keep their area text either way). */
  removeArea(area: string): Promise<boolean>;
  /** R19 people profiles (title, owned areas, start date). Everyone reads; owners edit. They drive owner suggestions. */
  profiles: Profile[];
  /** Saves one profile (replacing the one with the same name). Owners only; the server checks. */
  saveProfile(p: Profile): Promise<boolean>;
  /** R24: the signed-in person changes their own display name, with an Undo. Resolves "taken" when it means a teammate. */
  setMyName(name: string): Promise<"ok" | "taken" | "bad" | "failed">;
  /** R25: an owner sets (or clears) one person's title, with an Undo that puts back the old one. The link and areas stay.
   *  Pass userId for a signed-in teammate who has no profile yet: one is made under their display name, linked to them. */
  setTitle(person: { name: string; userId?: string | null }, title: string | null): Promise<boolean>;
  /** The viewer's own sign-in picture, when signed in. */
  meImage: string | null;
  /** R23: the names (normalized) that mean the viewer on cards: profiles linked to their account, or their exact display name.
   *  Never a first name or short form (src/lib/people/mine.ts). Drives "Yours" on Today and keeps follow-ups off their own cards. */
  myNames: string[];
  /** R23: says a name on the cards is the viewer's (claim) or lets go of it. Gives no extra access. */
  claimName(name: string, claim: boolean): Promise<boolean>;
  /** Moves a card to another area; written to history and undoable. */
  setArea(i: Item, area: string): Promise<boolean>;
  /** The company the desk works for, printed on every document ("" until an owner sets it). */
  company: string;
  /** True once the company was read from the server; until then "" means unknown, not missing. */
  companyKnown: boolean;
  /** Owners set the company name; the server checks. */
  saveCompany(name: string): Promise<boolean>;
  /** R22 goal dates per project (everyone reads; owners set). */
  goals: Goal[];
  /** Sets or clears a project's goal date, with an Undo that puts back exactly the old date. Owners only; the server checks. */
  setGoal(project: string, date: string | null): Promise<boolean>;
  /** Suggested deadlines worked back from the goals, one per open shareable card a goal reaches (lib/deadlines). */
  plans: Map<string, Plan>;
  /** R21: sets a card's due date by a person's tap; written to history, with Undo. */
  setDue(i: Item, date: string | null): Promise<boolean>;
  /** Sets several cards' dates in one tap; one Undo reverses each that is still as this set it. */
  setDues(list: { item: Item; date: string }[]): Promise<boolean>;
  /** R27 project status, note and lead (everyone reads; owners set). */
  projectInfo: ProjectInfo[];
  /** Sets (or clears, with null) a project's status, note and lead, with an Undo that puts back exactly what was there. Owners only. */
  setProjectInfo(project: string, info: ProjectInfoInput | null): Promise<boolean>;
  /** Renames a project on every card, meeting, goal and status, with an Undo that renames it back. Owners only. */
  renameProject(from: string, to: string): Promise<boolean>;
  /** Moves a card to another project (null: none); written to history, with Undo. The creator or an owner. */
  setItemProject(i: Item, project: string | null): Promise<boolean>;
  /** Sets or clears a card's owner; written to history, with Undo. The creator or an owner. */
  setOwner(i: Item, name: string | null): Promise<boolean>;
  /** Resolves true only when the change was saved (false on a conflict, a refusal, or a click while the card is busy). */
  move(i: Item, to: ItemStatus): Promise<boolean>;
  toggleSeal(i: Item): Promise<unknown>;
  /** R17: this card waits on another (null clears). The server checks loops and the sealed lane. */
  link(i: Item, waitsOn: string | null): Promise<boolean>;
  share(i: Item, userId: string): Promise<unknown>;
  acceptInvite(itemId: string): Promise<unknown>;
  undo(ev: ItemEvent): Promise<unknown>;
  reset(): Promise<unknown>;
  /** Fill this desk with the fictional demo (src/lib/demo). Safe to call twice. */
  loadDemo(): Promise<unknown>;
  demoBusy: boolean;
  refresh(): Promise<unknown>;
};

const Ctx = createContext<DeskState | null>(null);

export function useDesk(): DeskState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDesk must be used inside DeskProvider");
  return v;
}

/** The desk core. `live` is null for guests; `joining` while a signed-in user's workspace is being opened. */
export function DeskCore({ live, joining = false, startNotice = null, children }: { live: LiveSource | null; joining?: boolean; startNotice?: Notice; children: ReactNode }) {
  const [repo, setRepo] = useState<Repo | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [who, setWhoRaw] = useState<Who>("you");
  // Guests keep "Viewing as" for this tab, so a refresh mid demo stays on the colleague view (src/lib/viewer/stored.ts).
  const setWhoState = useCallback((w: Who) => { setWhoRaw(w); if (!live) saveWho(tabStore(), w); }, [live]);
  useEffect(() => { if (!live && readWho(tabStore()) === "colleague") queueMicrotask(() => setWhoRaw("colleague")); }, [live]);
  const actor = live ? live.me : DEMO_USERS[who];
  const other = DEMO_USERS[who === "you" ? "colleague" : "you"];
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<{ itemId: string; from: string }[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());

  const [draft, setDraftState] = useState<Draft>({ title: "", date: "", notes: "", project: "" });
  const [project, setProject] = useState<string | null>(null);
  const [workFilter, setWorkFilter] = useState<BriefFilter | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [readers, setReaders] = useState<Reader[]>(["local"]);
  const [reader, setReader] = useState<Reader>("local");
  const [outage, setOutage] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  // One action at a time per control: a double click or a slow network never sends the same change twice.
  const [pending, setPending] = useState<Set<string>>(new Set());
  const inFlight = useRef<Set<string>>(new Set());
  // One key per set of notes, so a retried read after a dropped response reuses the first meeting (R11).
  const readKey = useRef<{ sig: string; key: string } | null>(null);
  const [notice, setNotice] = useState<Notice>(startNotice);
  const [demoBusy, setDemoBusy] = useState(false);
  const readRun = useRun();
  const demoRun = useRun(4000);
  const readAbort = useRef<AbortController | null>(null);
  const autoDemo = useRef(false);
  // Reset demo (guest) keeps the old desk for one Undo; the fresh load's notice carries it.
  const resetBack = useRef<Back | null>(null);

  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [proposals, setProposals] = useState<StoredProposal[]>([]);
  const [areas, setAreasState] = useState<string[]>([]);
  const [storedProfiles, setProfilesState] = useState<Profile[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [company, setCompany] = useState("");
  // True once the company has been read from the server at least once, so a failed read never looks like "no company".
  const [companyKnown, setCompanyKnown] = useState(false);
  const [projectInfo, setProjectInfoState] = useState<ProjectInfo[]>([]);
  const [role, setRole] = useState<"owner" | "member" | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  // The fictional demo team always has its titles and areas (lib/demo/titles), so owner suggestions work on a demo desk
  // even when the demo was loaded before profiles existed. Real people keep exactly what the desk says.
  const profiles = useMemo(() => withDemoTitles(storedProfiles, items.flatMap((i) => [i.ownerName, i.roles?.responsible, i.roles?.approve, ...(i.roles?.consult ?? []), ...(i.roles?.support ?? []), ...(i.roles?.inform ?? [])])), [storedProfiles, items]);
  // False until the first snapshot lands, so panels never read an empty desk as "nothing here".
  const [loaded, setLoaded] = useState(false);
  // A card that leaves the viewer's board (sealed, unshared) closes the drawer for good, so it never reopens on its own.
  if (openId && !items.some((i) => i.id === openId)) setOpenId(null);
  const [history, setHistory] = useState<Record<string, ItemEvent[]>>({});
  const [lastEvent, setLastEvent] = useState<Record<string, ItemEvent | undefined>>({});
  const [shareable, setShareable] = useState(0);
  const [shareableItems, setShareableItems] = useState<Item[]>([]);

  useEffect(() => {
    let alive = true;
    if (live) {
      // Deferred so the first render never sets state synchronously inside the effect.
      queueMicrotask(() => { if (alive) { setRepo(live.repo); setMeta({ workspaceId: live.workspaceId, shared: [] }); } });
    } else if (!joining) {
      boot().then(({ repo, meta }) => { if (alive) { setRepo(repo); setMeta(meta); } });
    }
    return () => { alive = false; };
  }, [live, joining]);

  type Snap = { ms: Meeting[]; ps: StoredProposal[]; is: Item[]; evs: Record<string, ItemEvent | undefined>; all: Record<string, ItemEvent[]>; sh: Item[]; inv: Set<string>; mem: Member[]; pend: { itemId: string; from: string }[]; ar: string[]; role: "owner" | "member" | null; pf: Profile[]; gl: Goal[]; pi: ProjectInfo[]; co: string | null; scope: string; seq: number };
  // Snapshots are numbered when their load starts; an older one that lands late (a slow poll) is dropped, so a decided card
  // never comes back for a moment, or comes back marked New.
  const loadSeq = useRef(0);
  const appliedSeq = useRef(0);
  const load = useCallback(async (): Promise<Snap | null> => {
    if (!repo || !meta) return null;
    const seq = ++loadSeq.current;
    const [ms, ps, is, sh, ar, role, pf, gl, pi, co] = await Promise.all([
      repo.listMeetings(actor.id, meta.workspaceId),
      repo.listProposals(actor.id, meta.workspaceId, { status: "open" }),
      repo.listItems(actor.id, meta.workspaceId),
      repo.boardShareable(actor.id, meta.workspaceId),
      repo.listAreas(actor.id, meta.workspaceId).catch(() => [] as string[]),
      repo.myRole(actor.id, meta.workspaceId).catch(() => null),
      repo.listProfiles(actor.id, meta.workspaceId).catch(() => [] as Profile[]),
      // Older backends without goal dates answer with an error: no goals, no suggestions.
      repo.listGoals(actor.id, meta.workspaceId).catch(() => [] as Goal[]),
      // Older backends without project status answer with an error: no status shown.
      repo.listProjectInfo(actor.id, meta.workspaceId).catch(() => [] as ProjectInfo[]),
      // Older backends without a company answer with an error: no company yet.
      repo.getCompany(actor.id, meta.workspaceId).catch(() => null),
    ]);
    const evs: Record<string, ItemEvent | undefined> = {};
    const all: Record<string, ItemEvent[]> = {};
    const inv = new Set<string>();
    const lists = await Promise.all(is.map((i) => repo.listEvents(actor.id, i.id)));
    is.forEach((i, k) => {
      const list = lists[k];
      all[i.id] = list;
      evs[i.id] = [...list].reverse().find((e) => e.action !== "created" && e.action !== "invited");
      if (list.some((e) => e.action === "invited")) inv.add(i.id);
    });
    const [mem, pend] = live ? await Promise.all([live.listMembers(), live.myInvites()]) : [[], []];
    return { ms, ps, is, evs, all, sh, inv, mem, pend, ar, role, pf, gl, pi, co, scope: `${meta.workspaceId}:${actor.id}`, seq };
  }, [repo, meta, actor.id, live]);
  // New arrivals: each snapshot is compared with the last one for the same desk and viewer.
  const [fresh, setFresh] = useState<Map<string, number>>(new Map());
  const seen = useRef<Seen>(null);
  const seeFresh = useCallback((ids: readonly string[]) => setFresh((m) => {
    if (!ids.some((id) => m.has(id))) return m;
    const n = new Map(m); ids.forEach((id) => n.delete(id)); return n;
  }), []);
  const apply = useCallback((s: Snap | null) => {
    if (!s || s.seq < appliedSeq.current) return;
    appliedSeq.current = s.seq;
    setLoaded(true);
    const scope = s.scope;
    const { added, next } = arrivals(seen.current, scope, s.ps.map((p) => p.id));
    const viewerChanged = seen.current?.scope !== scope;
    seen.current = next;
    const open = new Set(next!.ids);
    setFresh((m) => {
      const n = new Map(viewerChanged ? [] : [...m].filter(([id]) => open.has(id)));
      const at = Date.now();
      added.forEach((id) => n.set(id, at));
      return n.size === m.size && [...n].every(([id, t]) => m.get(id) === t) ? m : n;
    });
    setMeetings(s.ms); setProposals(s.ps); setItems(s.is); setLastEvent(s.evs); setHistory(s.all); setShareable(s.sh.length); setShareableItems(s.sh); setInvited(s.inv); setMembers(s.mem); setInvites(s.pend); setAreasState(s.ar); setRole(s.role); setProfilesState(s.pf); setGoals(s.gl); setProjectInfoState(s.pi); if (s.co !== null) { setCompany(s.co); setCompanyKnown(true); }
  }, []);
  const refresh = useCallback(async () => apply(await load()), [apply, load]);

  useEffect(() => {
    let alive = true;
    const tick = () => load().then((s) => { if (alive) apply(s); }).catch(() => { /* next tick retries */ });
    tick();
    // Live mode: pick up teammates' changes. Guest mode is single-browser, so no polling.
    const timer = live ? setInterval(tick, 5000) : null;
    return () => { alive = false; if (timer) clearInterval(timer); };
  }, [load, apply, live]);

  useEffect(() => {
    let alive = true;
    fetch("/api/extract").then((r) => r.json()).then((j: { readers?: Reader[] }) => {
      if (!alive) return;
      const have = (j.readers ?? []).filter((r) => r === "claude" || (r === "openai" && live));
      const list: Reader[] = [...have, "local"];
      setReaders(list);
      setReader(list[0]);
    }).catch(() => { /* keep the built-in reader */ });
    return () => { alive = false; };
  }, [live]);

  // Notes sent from the room arrive once, prefilled, for the person to read and approve as usual. Intake then lands on them
  // and, at Line up, reads them on its own (IntakePage).
  const [handoff, setHandoff] = useState<number | null>(null);
  const clearHandoff = useCallback(() => setHandoff(null), []);
  const takeHandoff = useCallback(() => {
    let handed: string | null = null;
    try { handed = sessionStorage.getItem(DESK_HANDOFF_KEY); sessionStorage.removeItem(DESK_HANDOFF_KEY); } catch { handed = null; }
    if (!handed) return;
    const text = handed;
    queueMicrotask(() => { setDraftState({ notes: text, title: copy.room.deskTitle, date: new Date().toISOString().slice(0, 10), project: "" }); setNotice({ tone: "ok", text: copy.desk.fromRoom }); setHandoff(Date.now()); });
  }, []);
  useEffect(() => {
    takeHandoff();
    window.addEventListener("hrid-handoff", takeHandoff);
    return () => window.removeEventListener("hrid-handoff", takeHandoff);
  }, [takeHandoff]);

  const saveMeta = (m: Meta) => { setMeta(m); try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch { /* demo only */ } };

  const act = useCallback(async (fn: () => Promise<unknown>, ok?: string, lock?: string): Promise<boolean> => {
    if (lock) {
      if (inFlight.current.has(lock)) return false;
      inFlight.current.add(lock); setPending(new Set(inFlight.current));
    }
    let saved = false;
    try { await fn(); saved = true; if (ok) setNotice({ tone: "ok", text: ok }); }
    catch (e) { setNotice({ tone: "warn", text: e instanceof Conflict ? copy.desk.conflict : e instanceof Error ? e.message : String(e) }); }
    finally {
      // Release only after the board shows the new state, so a fast second click never sends a stale expected status.
      await refresh().catch(() => { /* next poll retries */ });
      if (lock) { inFlight.current.delete(lock); setPending(new Set(inFlight.current)); }
    }
    return saved;
  }, [refresh]);

  // A reversible change: save it, then offer Undo for exactly the event this call wrote, as a toast. The event must be new
  // (not in the snapshot taken before), by this viewer, of the expected kind and with the expected result; a no-op or a
  // colleague's change never gets an Undo button.
  const undoable = (i: Item, run: () => Promise<unknown>, text: string, wrote: (e: ItemEvent) => boolean) => act(async () => {
    const list = () => repo!.listEvents(actor.id, i.id).catch(() => [] as ItemEvent[]);
    const before = new Set((await list()).map((e) => e.id));
    await run();
    const ev = (await list()).filter((e) => !before.has(e.id) && e.actor === actor.id && wrote(e)).pop();
    if (ev) setNotice({ tone: "ok", text, undo: ev });
  }, undefined, `i:${i.id}`);

  // Counts are made from what this viewer can read; the clock only matters for "overdue", so a day boundary is close enough.
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setDay(new Date().toDateString());
    queueMicrotask(tick);
    const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);
  const projects = useMemo(() => (day ? summarize(items, proposals, meetings, new Date(day)) : []), [items, proposals, meetings, day]);
  const plans = useMemo(() => (day ? planDeadlines(items, goals, new Date(day)) : new Map<string, Plan>()), [items, goals, day]);
  // A picked project that no longer exists (after a reset or a switch of viewer) falls back to every project.
  const picked = project !== null && projects.some((p) => p.key === project) ? project : null;
  const pickedName = picked && picked !== NO_PROJECT ? picked : "";

  const aiScope = `${meta?.workspaceId ?? "none"}:${actor.id}`;
  const logAi = (e: Omit<AiEntry, "id" | "at">) => writeAiLog(aiScope, e);

  // Everyone the reader may match an owner to: signed-in members and the desk's People profiles (teammates who never sign in).
  const deskPeople = () => [...new Set([...(live ? members.map((x) => x.name) : [DEMO_USERS.you.name, DEMO_USERS.colleague.name]), ...profiles.map((p) => p.name)])].slice(0, 200);

  const readNotes = async (over?: Partial<Draft>): Promise<boolean> => {
    if (!repo || !meta || inFlight.current.has("read")) return false;
    inFlight.current.add("read");
    setBusy(true); setNotice(null);
    const use = { ...draft, ...over };
    const { notes, title, date } = use;
    const proj = use.project.trim() || pickedName;
    const t0 = Date.now();
    let logged = false;
    const ctl = new AbortController();
    readAbort.current = ctl;
    // A model read usually takes a few seconds per page of notes; the built-in reader is near instant.
    const expect = reader === "local" || outage ? 1500 : Math.min(30_000, 6000 + notes.length * 2);
    readRun.start(runs.read.label, runs.read.steps, expect);
    readRun.step(0, { note: reader === "local" || outage ? runs.read.noteLocal : runs.read.note });
    try {
      const sig = JSON.stringify([notes, title, date, proj]);
      if (!readKey.current || readKey.current.sig !== sig) readKey.current = { sig, key: newKey() };
      const clientKey = readKey.current.key;
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: aiHeaders(),
        body: JSON.stringify({ notes, reader, simulate: outage ? "outage" : undefined, meetingDate: date || null, knownPeople: deskPeople() }),
        signal: ctl.signal,
      });
      const out = (await res.json()) as ExtractResult & { reader?: Reader; requested?: Reader; fellBack?: boolean; guestLimited?: boolean };
      if (!out.ok) {
        logAi({ kind: "read", ok: false, ms: Date.now() - t0, by: null, fellBack: false, usage: usageOf(out) }); logged = true;
        if (out.code === "no_answer") setHandOpen(true);
        const why = outage ? copy.desk.outageNotice : out.message;
        readRun.fail(why);
        setNotice({ tone: "warn", text: why });
        return false;
      }
      // Past this point the read is being saved: it can no longer be stopped half way.
      readAbort.current = null;
      readRun.step(1, { expectMs: 1200, note: null });
      const meeting = await repo.saveMeeting(actor.id, meta.workspaceId, { title: title || out.meeting.title || copy.regions.paste.title, notes, meetingDate: date || null, clientKey, project: proj || null });
      readRun.step(2, { expectMs: 1500 });
      const saved = await repo.saveProposals(actor.id, meeting.id, out.proposals);
      logAi({ kind: "read", ok: true, ms: Date.now() - t0, ...readMeta(out, saved) }); logged = true;
      // No vendor names here: a neutral AI-drafted marker. Settings, AI and privacy says which vendor read it.
      const by = out.reader === "claude" || out.reader === "openai" ? copy.desk.readerAi : copy.ai.localMode;
      readKey.current = null; // saved: the next press is a new reading
      setNotice(out.fellBack && out.requested !== "local"
        ? { tone: "warn", text: `${copy.desk.found(out.proposals.length)} ${copy.desk.fellBack}` }
        : { tone: "ok", text: `${copy.desk.found(out.proposals.length)} ${by}` });
      await refresh();
      readRun.done(null);
      return true;
    } catch {
      if (ctl.signal.aborted) { readRun.cancel(runs.read.cancelled); return false; }
      if (!logged) logAi({ kind: "read", ok: false, ms: Date.now() - t0, by: null, fellBack: false });
      readRun.fail(copy.desk.networkError);
      setNotice({ tone: "warn", text: copy.desk.networkError });
      return false;
    } finally { setBusy(false); inFlight.current.delete("read"); readAbort.current = null; }
  };

  const ingest = async (m: Ingest): Promise<IngestResult> => {
    if (!repo || !meta) return { ok: false, why: "not_ready" };
    const notes = live ? m.notes : m.notes.slice(0, GUEST_INGEST_MAX);
    const t0 = Date.now();
    let logged = false;
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: aiHeaders(),
        body: JSON.stringify({ notes, reader, meetingDate: m.date, knownPeople: deskPeople() }),
        signal: m.signal,
      });
      const out = (await res.json()) as ExtractResult & { reader?: Reader; requested?: Reader; fellBack?: boolean; guestLimited?: boolean };
      if (!out.ok) { logAi({ kind: "sync", ok: false, ms: Date.now() - t0, by: null, fellBack: false, usage: usageOf(out) }); logged = true; return { ok: false, why: out.message }; }
      // The key is the source's own meeting id, so a second sync of the same meeting reuses the first one (R11).
      const meeting = await repo.saveMeeting(actor.id, meta.workspaceId, { title: m.title || out.meeting.title || copy.regions.paste.title, notes, meetingDate: m.date, clientKey: m.key, project: null });
      const saved = await repo.saveProposals(actor.id, meeting.id, out.proposals).catch(() => [] as StoredProposal[]); // already read once
      logAi({ kind: "sync", ok: true, ms: Date.now() - t0, ...readMeta(out, saved) }); logged = true;
      await refresh();
      return { ok: true, found: out.proposals.length, sealed: out.proposals.filter((p) => p.sensitivity.level === "sealed").length };
    } catch {
      if (m.signal?.aborted) return { ok: false, why: "cancelled" };
      if (!logged) logAi({ kind: "sync", ok: false, ms: Date.now() - t0, by: null, fellBack: false });
      return { ok: false, why: copy.desk.networkError };
    }
  };

  const addHand = async (h: HandInput): Promise<boolean> => {
    if (!repo || !meta || inFlight.current.has("hand")) return false;
    inFlight.current.add("hand"); setBusy(true);
    try {
      const proposal = handProposal(h);
      const meeting = await repo.saveMeeting(actor.id, meta.workspaceId, { title: proposal.title, notes: handNotes(h), meetingDate: null, clientKey: newKey(), project: pickedName || copy.projects.handDefault });
      await repo.saveProposals(actor.id, meeting.id, [proposal]);
      setNotice({ tone: "ok", text: copy.hand.added });
      await refresh();
      return true;
    } catch (e) {
      setNotice({ tone: "warn", text: e instanceof Error ? e.message : String(e) });
      return false;
    } finally { setBusy(false); inFlight.current.delete("hand"); }
  };

  const nameOf = useCallback((id: string) => {
    const m = members.find((x) => x.userId === id)?.name;
    if (m) return m;
    if (live && id === live.me.id) return live.me.name;
    return Object.values(DEMO_USERS).find((u) => u.id === id)?.name ?? id;
  }, [members, live]);

  const pendingShares = useMemo(
    () => live
      ? invites.filter((v) => !items.some((i) => i.id === v.itemId))
      : (who === "colleague" && meta ? meta.shared.filter((id) => !items.some((i) => i.id === id)).map((itemId) => ({ itemId })) : []),
    [live, invites, who, meta, items],
  );

  // The demo is loaded as the guest "you" (Sam) or the signed-in user, so the sealed card belongs to the loader.
  const demoApi = demoRun.api;
  const loadDemoNow = useCallback(async (after = false) => {
    if (!repo || !meta) return;
    const by = live ? live.me.id : DEMO_USERS.you.id;
    setDemoBusy(true);
    demoApi.start(runs.demo.label, runs.demo.steps, live ? 2500 : 400);
    try {
      const r = await loadDemo(repo, by, meta.workspaceId, (s) => {
        if (s.stage === "meetings") demoApi.step(0, { within: s.of ? s.meetings / s.of : null, note: runs.demo.meeting(Math.min(s.meetings + 1, s.of), s.of) });
        else demoApi.step(1, { note: null, expectMs: live ? 1500 : 300 });
      });
      if (!live) setWhoState("you");
      const back = resetBack.current; resetBack.current = null;
      setNotice({ tone: "ok", text: after ? copy.demo.reset(r.approved, r.waiting) : copy.demo.loaded(r.approved, r.waiting), back: back ?? undefined });
      demoApi.done(null);
    } catch { setNotice({ tone: "warn", text: copy.demo.failed }); demoApi.fail(copy.demo.failed); }
    // The demo's seeded cards are not "new arrivals": the next snapshot is a fresh baseline.
    finally { setDemoBusy(false); seen.current = null; await refresh().catch(() => { /* next poll retries */ }); }
  }, [repo, meta, live, refresh, setWhoState, demoApi]);

  // Reset demo (guest or owner) leaves a one-shot mark, so the fresh desk loads the light demo as soon as it is ready.
  // Guests can also open /?demo=1 to land on a filled desk (showcase links and recordings).
  useEffect(() => {
    if (!repo || !meta) return;
    if (takeDemoNext()) { queueMicrotask(() => { void loadDemoNow(true); }); return; }
    if (live || autoDemo.current || !wantsDemo()) return;
    autoDemo.current = true;
    queueMicrotask(() => { void loadDemoNow(); });
  }, [live, repo, meta, loadDemoNow]);

  const mineNames = useMemo(() => myNames({ id: actor.id, name: actor.name }, profiles), [actor.id, actor.name, profiles]);

  const value: DeskState = {
    mode: live ? "live" : joining ? "joining" : repo ? "guest" : "loading",
    live, repo, workspaceId: meta?.workspaceId ?? null,
    actor, personName: live ? live.me.name : null,
    who, setWho: (w) => { setWhoState(w); setShareableItems([]); setNotice(null); setOpenId(null); setWorkFilter(null); }, other,
    viewerIsColleague: !live && who === "colleague",
    members, nameOf,
    meetings, proposals, items, history, lastEvent, shareable, shareableItems, invited, sharedLocal: meta?.shared ?? [], pendingShares,
    draft, setDraft: (d) => setDraftState((s) => ({ ...s, ...d })),
    projects, project: picked, setProject, workFilter, setWorkFilter,
    openId: openId && items.some((i) => i.id === openId) ? openId : null, openItem: setOpenId,
    loadSample: () => { const n = demoOffset(localDay()); setDraftState({ notes: shiftText(SEED_MEETING.notes, n), title: SEED_MEETING.title, date: shiftText(SEED_MEETING.meetingDate, n), project: copy.projects.sampleProject }); },
    readers, reader, setReader, outage, setOutage, handOpen, setHandOpen,
    busy, pending, notice, say: setNotice,
    readNotes, ingest, addHand, aiScope, logAi, loaded, fresh, seeFresh, handoff, clearHandoff,
    readRun: readRun.run, demoRun: demoRun.run,
    cancelRead: () => { if (readAbort.current) { readRun.cancelling(); readAbort.current.abort(); } },
    approve: (p, edits) => act(() => repo!.acceptProposal(actor.id, p.id, edits), copy.desk.approvedToast, `p:${p.id}`),
    approveShared: (p, edits) => act(async () => {
      // Checked again here with the final text: if the edits name someone, the card stays sealed.
      const item = await repo!.acceptProposal(actor.id, p.id, edits);
      if (item.sealed && topicOnly(p.data, { title: edits?.title, ownerName: edits?.ownerName })) await repo!.setSealed(actor.id, item.id, false);
    }, copy.desk.approvedShared, `p:${p.id}`),
    reject: async (p) => {
      const ok = await act(() => repo!.rejectProposal(actor.id, p.id), undefined, `p:${p.id}`);
      // Undo reopens only this proposal, and only if it is still the creator's and still rejected (the server checks both).
      if (ok) setNotice({ tone: "ok", text: copy.desk.rejectedToast, back: { id: `reject:${p.id}`, lock: `p:${p.id}`, run: () => act(() => repo!.reopenProposal(actor.id, p.id), toast.reopened, `p:${p.id}`) } });
      return ok;
    },
    approveAll: async (editsFor) => {
      // Same gate as the quick yes: sealed work and anything about one person get a one-by-one look.
      const standard = proposals.filter((p) => canGraduate(p.data));
      if (!repo || !standard.length) return;
      let done = 0;
      await act(async () => {
        try { for (const p of standard) { await repo.acceptProposal(actor.id, p.id, editsFor?.(p)); done++; } }
        catch (e) { throw new Error(`${trustCopy.partial(done, standard.length)} ${e instanceof Error ? e.message : String(e)}`); }
      }, copy.desk.approvedMany(standard.length), "approve-all");
    },
    approveMany: async (asked, editsFor) => {
      // Checked again here, whoever calls: sealed or one-person work never goes through a quick yes.
      const ps = asked.filter((p) => canGraduate(p.data));
      if (!repo || !ps.length) return false;
      let done = 0;
      return act(async () => {
        try { for (const p of ps) { await repo.acceptProposal(actor.id, p.id, editsFor?.(p)); done++; } }
        catch (e) { throw new Error(`${trustCopy.partial(done, ps.length)} ${e instanceof Error ? e.message : String(e)}`); }
      }, copy.desk.approvedMany(ps.length), "approve-quick");
    },
    clearSourced: async () => {
      const from = new Set(meetings.filter((m) => m.source).map((m) => m.id));
      const mine = proposals.filter((p) => from.has(p.meetingId));
      if (!repo || !mine.length) return;
      const done: string[] = [];
      const ok = await act(async () => {
        for (let i = 0; i < mine.length; i += 10) await Promise.all(mine.slice(i, i + 10).map(async (p) => { await repo.rejectProposal(actor.id, p.id); done.push(p.id); }));
      }, undefined, "clear-sourced");
      // Undo reopens exactly the proposals this clear rejected, never ones rejected earlier by hand.
      if (done.length) setNotice({ tone: ok ? "ok" : "warn", text: copy.sources.cleared(done.length), back: { id: `clear:${done[0]}:${done.length}`, lock: "clear-sourced", run: () => act(async () => {
        for (let i = 0; i < done.length; i += 10) await Promise.all(done.slice(i, i + 10).map((id) => repo.reopenProposal(actor.id, id)));
      }, toast.reopenedMany(done.length), "clear-sourced") } });
    },
    areas, role, profiles, meImage: live?.me.image ?? null,
    myNames: mineNames,
    claimName: (name, claim) => act(async () => { if (meta) setProfilesState(await repo!.claimProfile(actor.id, meta.workspaceId, name, claim)); }, claim ? mineCopy.claimed(name) : mineCopy.released(name), "claim"),
    setMyName: async (raw) => {
      const clean = cleanDisplayName(raw);
      if (!clean) return "bad";
      const set = live?.setMyName;
      if (!set || inFlight.current.has("my-name")) return "failed";
      inFlight.current.add("my-name"); setPending(new Set(inFlight.current));
      try {
        const r = await set(clean);
        const prev = r.previous;
        const undo = live?.undoMyName;
        setNotice({ tone: "ok", text: namesCopy.saved(r.name), back: undo && prev && prev !== r.name ? { id: `name:${Date.now()}`, lock: "my-name", run: async () => {
          try { const out = await undo({ ...r, previous: prev }); setNotice({ tone: "ok", text: namesCopy.undone(out.name) }); }
          catch (e) { setNotice({ tone: "warn", text: errorCode(e) === "Conflict" || e instanceof Conflict ? copy.desk.conflict : namesCopy.failed }); }
          await refresh().catch(() => undefined);
        } } : undefined });
        return "ok";
      } catch (e) {
        return e instanceof Conflict || errorCode(e) === "Conflict" ? "taken" : "failed";
      } finally {
        inFlight.current.delete("my-name"); setPending(new Set(inFlight.current));
        await refresh().catch(() => undefined);
      }
    },
    setTitle: async (person, title) => {
      if (!meta || !repo) return false;
      const t = title?.trim() || null;
      const byLink = person.userId ? profiles.find((p) => p.userId === person.userId) : undefined;
      const had = byLink ?? profiles.find((p) => normName(p.name) === normName(person.name));
      const name = had?.name ?? person.name;
      const before = had?.title ?? null;
      if (before === t) return true;
      // No userId field: the server keeps whatever link is stored. A new profile for a signed-in teammate is linked to them.
      const next = (title: string | null): Profile => had
        ? { name, title, areas: had.areas, startDate: had.startDate }
        : { name, title, areas: [], startDate: null, ...(person.userId ? { userId: person.userId } : {}) };
      const ok = await act(async () => { setProfilesState(await repo.upsertProfile(actor.id, meta.workspaceId, next(t))); }, undefined, "profiles");
      if (ok) setNotice({ tone: "ok", text: namesCopy.titleSaved(name, t), back: { id: `title:${name}:${Date.now()}`, lock: "profiles", run: () => act(async () => {
        const now = (await repo.listProfiles(actor.id, meta.workspaceId)).find((p) => normName(p.name) === normName(name));
        // Undo only over our own change: if someone retitled them since, leave it.
        if ((now?.title ?? null) !== t) throw new Conflict();
        setProfilesState(await repo.upsertProfile(actor.id, meta.workspaceId, { name, title: before, areas: now?.areas ?? [], startDate: now?.startDate ?? null }));
      }, namesCopy.titleUndone(name), "profiles") } });
      return ok;
    },
    saveProfile: (pr) => act(async () => { if (meta) setProfilesState(await repo!.upsertProfile(actor.id, meta.workspaceId, pr)); }, profilesCopy.saved, "profiles"),
    setAreas: (list) => act(async () => { if (meta) setAreasState(await repo!.setAreas(actor.id, meta.workspaceId, list)); }, copy.areas.saved, "areas"),
    removeArea: async (area) => {
      const ok = await act(async () => { if (meta) setAreasState(await repo!.setAreas(actor.id, meta.workspaceId, areas.filter((x) => x !== area))); }, undefined, "areas");
      if (ok) setNotice({ tone: "ok", text: copy.areas.removed(area), back: { id: `area:${area}:${Date.now()}`, lock: "areas", run: () => act(async () => {
        // Reads the list at undo time, so an area added in between is kept; only the removed one comes back.
        if (!meta) return;
        const now = await repo!.listAreas(actor.id, meta.workspaceId);
        if (!now.includes(area)) setAreasState(await repo!.setAreas(actor.id, meta.workspaceId, [...now, area]));
      }, copy.areas.restored(area), "areas") } });
      return ok;
    },
    setArea: (i, area) => act(() => repo!.setArea(actor.id, i.id, area), undefined, `i:${i.id}`),
    company, companyKnown,
    saveCompany: (name) => act(async () => { if (meta) setCompany(await repo!.setCompany(actor.id, meta.workspaceId, name)); }, companyCopy.saved, "company"),
    goals, plans,
    setGoal: async (project, date) => {
      const prev = goals.find((g) => g.project.toLowerCase() === project.trim().toLowerCase())?.date ?? null;
      const ok = await act(async () => { if (meta) setGoals(await repo!.setGoal(actor.id, meta.workspaceId, project, date)); }, undefined, "goals");
      if (ok && prev !== date) setNotice({ tone: "ok", text: date ? dlCopy.goalSaved(shortDate(date) ?? date) : dlCopy.goalCleared, back: { id: `goal:${project}:${Date.now()}`, lock: "goals", run: () => act(async () => {
        if (!meta) return;
        // Like card undo (R15): put the old date back only if the goal is still what this change made it.
        const cur = (await repo!.listGoals(actor.id, meta.workspaceId)).find((g) => g.project.toLowerCase() === project.trim().toLowerCase())?.date ?? null;
        if (cur !== date) throw new Error(dlCopy.goalChangedSince);
        setGoals(await repo!.setGoal(actor.id, meta.workspaceId, project, prev));
      }, dlCopy.goalRestored, "goals") } });
      return ok;
    },
    projectInfo,
    setProjectInfo: async (project, info) => {
      if (!meta || !repo) return false;
      const name = project.trim();
      const prev = infoFor(projectInfo, name);
      const ok = await act(async () => { setProjectInfoState(await repo.setProjectInfo(actor.id, meta.workspaceId, name, info)); }, undefined, "project-info");
      if (ok) setNotice({ tone: "ok", text: pbCopy.saved(name), back: { id: `pinfo:${name}:${Date.now()}`, lock: "project-info", run: () => act(async () => {
        // Like card undo (R15): put the old basics back only if they are still what this change made them.
        const cur = infoFor(await repo.listProjectInfo(actor.id, meta.workspaceId), name);
        if (info === null ? cur !== null : !cur || cur.status !== info.status) throw new Error(pbCopy.changedSince);
        setProjectInfoState(await repo.setProjectInfo(actor.id, meta.workspaceId, name, prev ? { status: prev.status, note: prev.note, lead: prev.lead } : null));
      }, pbCopy.restored(name), "project-info") } });
      return ok;
    },
    renameProject: async (from, to) => {
      if (!meta || !repo) return false;
      let done: string | null = null;
      const ok = await act(async () => {
        try { done = await repo.renameProject(actor.id, meta.workspaceId, from, to); }
        catch (e) { if (e instanceof Conflict) throw new Error(pbCopy.renameTaken); throw e; }
      }, undefined, "project-rename");
      const was = from.trim();
      if (ok && done) {
        const now = done as string;
        if (project !== null && project.toLowerCase() === was.toLowerCase()) setProject(now);
        setNotice({ tone: "ok", text: pbCopy.renamed(was, now), back: { id: `rename:${now}:${Date.now()}`, lock: "project-rename", run: () => act(async () => {
          await repo.renameProject(actor.id, meta.workspaceId, now, was);
          setProject((p) => (p !== null && p.toLowerCase() === now.toLowerCase() ? was : p));
        }, pbCopy.renameUndone(was), "project-rename") } });
      }
      return ok;
    },
    setItemProject: (i, to) => undoable(i, () => repo!.setItemProject(actor.id, i.id, to), cardCopy.moved(to?.trim() || null), (e) => e.action === "project"),
    setOwner: (i, name) => undoable(i, () => repo!.setOwner(actor.id, i.id, name), cardCopy.ownerSet(name?.trim() || null), (e) => e.action === "owner"),
    setDue: (i, date) => undoable(i, () => repo!.setDue(actor.id, i.id, date), dlCopy.setOne(shortDate(date) ?? ""), (e) => e.action === "due" && (e.after?.dueDate ?? null) === date),
    setDues: async (list) => {
      const wrote: ItemEvent[] = [];
      const ok = await act(async () => {
        for (const { item, date } of list) {
          const before = new Set((await repo!.listEvents(actor.id, item.id)).map((e) => e.id));
          await repo!.setDue(actor.id, item.id, date);
          const ev = (await repo!.listEvents(actor.id, item.id)).filter((e) => !before.has(e.id) && e.actor === actor.id && e.action === "due").pop();
          if (ev) wrote.push(ev);
        }
      }, undefined, "set-dues");
      if (wrote.length) setNotice({ tone: ok ? "ok" : "warn", text: ok ? dlCopy.setAllDone(wrote.length) : dlCopy.setSome(wrote.length, list.length), back: { id: `dues:${wrote.map((e) => e.id).join(",")}`, lock: "set-dues", run: async () => {
        // Each card goes back only if it still has the date this set gave it (R15 refuses the rest, and they stay as they are).
        let back = 0;
        await act(async () => { for (const ev of wrote) if (await repo!.undoEvent(actor.id, ev.id).then(() => true, () => false)) back++; }, undefined, "set-dues");
        setNotice({ tone: back ? "ok" : "warn", text: back ? toast.undone : dlCopy.undoneNone });
      } } });
      return ok;
    },
    move: (i, to) => undoable(i, () => repo!.moveItem(actor.id, i.id, to, { expected: i.status }), toast.moved(to === "done" ? copy.lanes.done : to === "in_progress" ? copy.lanes.inProgress : copy.lanes.open), (e) => e.action === "moved" && e.after?.status === to),
    link: (i, waitsOn) => act(async () => {
      try { await repo!.setWaitsOn(actor.id, i.id, waitsOn); }
      catch (e) { if (e instanceof Conflict || e instanceof AccessDenied || e instanceof NotFound) throw new Error(copy.waits.refused); throw e; }
    }, undefined, `i:${i.id}`),
    toggleSeal: (i) => {
      // Sealing takes the item out of the brief at once, before the server round trip.
      if (!i.sealed) setShareableItems((prev) => prev.filter((x) => x.id !== i.id));
      return undoable(i, () => repo!.setSealed(actor.id, i.id, !i.sealed), i.sealed ? toast.unsealed : toast.sealed, (e) => e.action === (i.sealed ? "unsealed" : "sealed") && e.after?.sealed === !i.sealed);
    },
    share: (i, userId) => act(async () => {
      await repo!.inviteToItem(actor.id, i.id, userId);
      if (!live && meta) saveMeta({ ...meta, shared: [...meta.shared, i.id] });
    }, live ? copy.desk.sharedToast(nameOf(userId)) : undefined),
    acceptInvite: (itemId) => act(() => repo!.acceptInvite(actor.id, itemId)),
    undo: (ev) => act(() => repo!.undoEvent(actor.id, ev.id), toast.undone, `i:${ev.itemId}`),
    reset: async () => {
      // A guest reset wipes this browser's demo desk, so it keeps the old copy for one Undo (in memory, this tab only).
      let kept: { data: string | null; meta: string | null } | null = null;
      try { kept = { data: localStorage.getItem(DATA_KEY), meta: localStorage.getItem(META_KEY) }; localStorage.removeItem(DATA_KEY); localStorage.removeItem(META_KEY); } catch { /* demo only */ }
      const fresh = async (text: string | null, back?: Back) => {
        const b = await boot();
        setRepo(b.repo); setMeta(b.meta); setWhoState("you"); setDraftState({ title: "", date: "", notes: "", project: "" }); setProject(null); setWorkFilter(null);
        setNotice(text ? { tone: "ok", text, back } : null);
      };
      const had = kept && kept.data !== null ? kept : null;
      // The fresh desk loads the light demo (Mo, Dec 6: reset returns to a clean, light starting point, not an empty one).
      resetBack.current = had ? { id: `reset:${Date.now()}`, run: async () => {
        try { localStorage.setItem(DATA_KEY, had.data!); if (had.meta !== null) localStorage.setItem(META_KEY, had.meta); else localStorage.removeItem(META_KEY); } catch { /* demo only */ }
        await fresh(copy.desk.resetUndone);
      } } : null;
      markDemoNext();
      await fresh(had ? copy.desk.resetDone : null);
    },
    loadDemo: () => loadDemoNow(), demoBusy,
    refresh,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Counts for the AI activity log: which reader answered and what it made. Never text. */
function readMeta(out: { proposals: { sensitivity: { level: string }; flags: unknown[] }[]; reader?: Reader; requested?: Reader; fellBack?: boolean; guestLimited?: boolean }, saved: StoredProposal[]) {
  return {
    by: out.reader === "claude" || out.reader === "openai" || out.reader === "local" ? out.reader : null,
    // A fallback is any answer from the built-in reader when a model was asked for (outage, guest limit or refusal).
    fellBack: out.fellBack === true || out.guestLimited === true || (!!out.requested && out.requested !== "local" && out.reader === "local"),
    found: out.proposals.length,
    sealed: out.proposals.filter((p) => p.sensitivity.level === "sealed").length,
    flagged: out.proposals.filter((p) => p.flags.length > 0).length,
    proposalIds: saved.map((p) => p.id),
    usage: usageOf(out),
  };
}

const DEMO_NEXT = "hrid-demo-next";
/** Asks the next desk that is ready (this tab only) to load the light demo: set by Reset demo. */
export function markDemoNext() { try { sessionStorage.setItem(DEMO_NEXT, "1"); } catch { /* the person can press Load */ } }
function takeDemoNext(): boolean {
  try { const v = sessionStorage.getItem(DEMO_NEXT) === "1"; if (v) sessionStorage.removeItem(DEMO_NEXT); return v; } catch { return false; }
}

/** True when the page was opened with ?demo=1. */
function wantsDemo(): boolean {
  try { return new URLSearchParams(window.location.search).get("demo") === "1"; } catch { return false; }
}
