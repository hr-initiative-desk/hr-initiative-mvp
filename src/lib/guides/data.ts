// The Guides page's model: types over the guides copy, search and filter, and the shot list. Pure, so it is unit
// tested without rendering. Shots and their hotspot boxes come from shots.json (scripts/guide-shots.mjs).
import shotsJson from "./shots.json";
import { guides } from "@/ui/copy/guides";

export type Shelf = keyof typeof guides.shelves;
export type Topic = keyof typeof guides.topics;
export const SHELVES = Object.keys(guides.shelves) as Shelf[];
export const TOPICS = Object.keys(guides.topics) as Topic[];

export type Box = { x: number; y: number; w: number; h: number };
export type ShotInfo = { file: string; width: number; height: number; targets: Record<string, Box> };
export const SHOTS = shotsJson as Record<string, ShotInfo>;

export type Spot = { target: string; title: string; body: string };
export type Block =
  | { p: string }
  | { steps: readonly string[] }
  | { list: readonly string[] }
  | { note: string }
  | { shot: string; caption: string; alt: string }
  | { demo: string; title: string; spots: readonly Spot[] }
  | { heat: true }
  | { try: string; label: string };

export type Article = { id: string; shelf: Shelf; topic: Topic; mins: number; title: string; blocks: readonly Block[]; related: readonly string[] };

export const ARTICLES = guides.articles as unknown as readonly Article[];
export const articleById = (id: string) => ARTICLES.find((a) => a.id === id);

/** Every word a reader could search for in one article. */
export function articleText(a: Article): string {
  const parts: string[] = [a.title, guides.topics[a.topic]];
  for (const b of a.blocks) {
    if ("p" in b) parts.push(b.p);
    else if ("note" in b) parts.push(b.note);
    else if ("steps" in b) parts.push(...b.steps);
    else if ("list" in b) parts.push(...b.list);
    else if ("shot" in b) parts.push(b.caption, b.alt);
    else if ("demo" in b) parts.push(b.title, ...b.spots.flatMap((s) => [s.title, s.body]));
  }
  return parts.join(" ");
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ");

/** Every word of the query must appear (prefix match), so "seal" finds sealed and "invite team" narrows. */
export function matches(a: Article, query: string): boolean {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm(articleText(a)).split(/\s+/);
  return words.every((w) => hay.some((h) => h.startsWith(w)));
}

/** Titles that start with the query first, then other title hits, then the order the guides are written in. */
export function filterArticles({ shelf, topic, query }: { shelf: Shelf; topic: Topic | null; query: string }) {
  const hit = ARTICLES.filter((a) => (!topic || a.topic === topic) && matches(a, query));
  const q = norm(query).trim();
  const score = (a: Article) => (!q ? 0 : norm(a.title).startsWith(q) ? 0 : norm(a.title).includes(q) ? 1 : 2);
  const shown = hit.filter((a) => a.shelf === shelf).sort((x, y) => score(x) - score(y));
  const elsewhere = hit.filter((a) => a.shelf !== shelf);
  return { shown, elsewhere };
}

export const shelfCount = (s: Shelf) => ARTICLES.filter((a) => a.shelf === s).length;
