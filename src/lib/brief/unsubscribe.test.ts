import { describe, it, expect, vi } from "vitest";
import { show, turnOff } from "./unsubscribe";

const T = "a".repeat(43);
const u = (t: string) => new URL(`https://desk.example/api/brief/unsubscribe?t=${encodeURIComponent(t)}`);

describe("unsubscribe page", () => {
  it("GET only shows a button and never turns anything off", async () => {
    const r = show(u(T));
    const html = await r.text();
    expect(r.status).toBe(200);
    expect(html).toContain('method="post"');
    expect(r.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
  it("refuses junk and escapes nothing into the page", async () => {
    const r = show(u(`"><script>x</script>`));
    expect(r.status).toBe(400);
    expect(await r.text()).not.toContain("<script>x");
  });
  it("POST calls the backend once with the token and says done", async () => {
    const off = vi.fn(async () => ({ ok: true }));
    const r = await turnOff(u(T), off);
    expect(off).toHaveBeenCalledWith(T);
    expect(await r.text()).toContain("weekly brief email is off");
    expect((await turnOff(u("bad"), off)).status).toBe(400);
    expect(off).toHaveBeenCalledTimes(1);
    expect((await turnOff(u(T), async () => ({ ok: false }))).status).toBe(404);
    expect((await turnOff(u(T), async () => { throw new Error("down"); })).status).toBe(503);
  });
});
