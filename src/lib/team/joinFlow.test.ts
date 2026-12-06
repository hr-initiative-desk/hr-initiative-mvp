import { describe, it, expect } from "vitest";
import { INVITE_KEY, REDEEM_RETRY_MS, clearRedeem, joinRedirect, joinStep, markRedeem, peekInviteToken, readRedeem, triedRedeem } from "./joinFlow";

const TOK = `inv_${"a".repeat(43)}`;
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const base = { signedIn: false, ticket: false, status: null, token: false, tried: false };

describe("joinStep: what /join shows", () => {
  it("a copied or WhatsApp link (token, no ticket) fetches a ticket instead of opening sign-in (the Dec 6 bug)", () => {
    expect(joinStep({ ...base, token: true })).toEqual({ kind: "redeem" });
  });
  it("the emailed link (ticket) opens sign-up, or sign-in when the provider says the email has an account", () => {
    expect(joinStep({ ...base, ticket: true, status: "sign_up", token: true })).toEqual({ kind: "sign_up" });
    expect(joinStep({ ...base, ticket: true, status: null })).toEqual({ kind: "sign_up" });
    expect(joinStep({ ...base, ticket: true, status: "sign_in" })).toEqual({ kind: "sign_in" });
  });
  it("never loops: back without a ticket after one try is stuck, not another redirect", () => {
    expect(joinStep({ ...base, token: true, tried: true })).toEqual({ kind: "stuck" });
  });
  it("no invite at all is plain sign-in; signed in goes home", () => {
    expect(joinStep(base)).toEqual({ kind: "sign_in" });
    expect(joinStep({ ...base, signedIn: true, token: true, ticket: true })).toEqual({ kind: "signed_in" });
  });
});

describe("joinRedirect: invite links on any page go to /join", () => {
  it("old links to / with or without a ticket", () => {
    expect(joinRedirect(`https://d.example/?invite=${TOK}`)).toBe(`/join?invite=${TOK}`);
    expect(joinRedirect(`https://d.example/?__clerk_ticket=t&__clerk_status=sign_up&invite=${TOK}`)).toBe(`/join?__clerk_ticket=t&__clerk_status=sign_up&invite=${TOK}`);
  });
  it("leaves /join and ordinary pages alone", () => {
    expect(joinRedirect(`https://d.example/join?invite=${TOK}`)).toBeNull();
    expect(joinRedirect("https://d.example/work?x=1")).toBeNull();
  });
});

describe("token storage", () => {
  it("reads the token from the address first, then this tab's storage, and ignores junk", () => {
    const s = mem();
    expect(peekInviteToken(`https://d.example/join?invite=${TOK}`, s)).toBe(TOK);
    expect(peekInviteToken("https://d.example/join", s)).toBeNull();
    s.setItem(INVITE_KEY, TOK);
    expect(peekInviteToken("https://d.example/join", s)).toBe(TOK);
    expect(peekInviteToken("https://d.example/join?invite=junk", mem())).toBeNull();
    expect(peekInviteToken(`https://d.example/join?invite=${TOK}`, null)).toBe(TOK);
  });
  it("remembers one redeem try per token for a minute, then allows another", () => {
    const s = mem();
    expect(triedRedeem(TOK, s)).toBe(false);
    markRedeem(TOK, s, 1_000);
    expect(triedRedeem(TOK, s, 1_000 + REDEEM_RETRY_MS - 1)).toBe(true);
    expect(triedRedeem(TOK, s, 1_000 + REDEEM_RETRY_MS)).toBe(false);
    markRedeem(TOK, s);
    expect(triedRedeem(TOK, s)).toBe(true);
    expect(triedRedeem(`inv_${"b".repeat(43)}`, s)).toBe(false);
    clearRedeem(s);
    expect(triedRedeem(TOK, s)).toBe(false);
    const broken = { getItem: () => { throw new Error("x"); }, setItem: () => { throw new Error("x"); }, removeItem: () => { throw new Error("x"); } };
    expect(triedRedeem(TOK, broken)).toBe(false);
    expect(() => markRedeem(TOK, broken)).not.toThrow();
  });
});

describe("readRedeem", () => {
  it("accepts only the three answers, and only https links", () => {
    expect(readRedeem({ next: "go", url: "https://x.clerk.accounts.dev/v1/tickets/accept?ticket=t" })).toEqual({ next: "go", url: "https://x.clerk.accounts.dev/v1/tickets/accept?ticket=t" });
    expect(readRedeem({ next: "go", url: "javascript:alert(1)" })).toBeNull();
    expect(readRedeem({ next: "sign_in", email: "a@b.co" })).toEqual({ next: "sign_in", email: "a@b.co" });
    expect(readRedeem({ next: "closed" })).toEqual({ next: "closed" });
    expect(readRedeem({ next: "email_only", email: "a@b.co" })).toEqual({ next: "email_only", email: "a@b.co" });
    expect(readRedeem({ error: "provider" })).toBeNull();
    expect(readRedeem(null)).toBeNull();
  });
});
