import "server-only";
// Sealed cookies for connector tokens: AES-256-GCM with a key derived from a server secret, httpOnly, never readable by page code.
// The token lives with the person's browser, not in a shared database, so one person's Granola never reaches anyone else's desk.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(): Buffer | null {
  const secret = process.env.CONNECTOR_SECRET || process.env.CLERK_SECRET_KEY;
  return secret ? createHash("sha256").update(`hrid-connectors:v1:${secret}`).digest() : null;
}

export const vaultReady = () => key() !== null;

export function seal(value: unknown): string {
  const k = key();
  if (!k) throw new Error("no_secret");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  const body = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

export function open<T>(sealed: string | undefined): T | null {
  const k = key();
  if (!k || !sealed) return null;
  try {
    const raw = Buffer.from(sealed, "base64url");
    const d = createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch { return null; }
}
