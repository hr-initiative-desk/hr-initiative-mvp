// Test-only stand-in for LiveKit, used by scripts/e2e-room-multi.mjs. It relays notes, join and leave, and mic state between
// browsers on this machine. It trusts the identity in the token, so it listens on localhost only and never ships with the app.
import { WebSocketServer } from "ws";

export function startRelay(port = 7881) {
  const wss = new WebSocketServer({ host: "127.0.0.1", port });
  const people = new Map(); // socket -> { id, name, micOn, speaking }
  const all = (msg) => { const s = JSON.stringify(msg); for (const ws of people.keys()) ws.send(s); };
  const others = (from, msg) => { const s = JSON.stringify(msg); for (const ws of people.keys()) if (ws !== from) ws.send(s); };
  const roster = () => all({ t: "peers", peers: [...people.values()] });
  wss.on("connection", (ws, req) => {
    let who;
    try { who = JSON.parse(new URL(req.url, "http://x").searchParams.get("token")); } catch { ws.close(); return; }
    if (!who?.id || !who?.name) { ws.close(); return; }
    people.set(ws, { id: who.id, name: who.name, micOn: false, speaking: false });
    ws.send(JSON.stringify({ t: "welcome", me: { id: who.id, name: who.name } }));
    others(ws, { t: "joined", name: who.name });
    roster();
    ws.on("message", (raw) => {
      let m; try { m = JSON.parse(String(raw)); } catch { return; }
      const p = people.get(ws); if (!p) return;
      if (m.t === "mic") { p.micOn = Boolean(m.on); roster(); }
      // The relay stamps the sender itself, like LiveKit does, so a browser cannot speak as someone else.
      if (m.t === "note" && typeof m.text === "string") all({ t: "note", from: { id: p.id, name: p.name }, text: m.text });
    });
    ws.on("close", () => { const p = people.get(ws); people.delete(ws); if (p) { all({ t: "left", name: p.name }); roster(); } });
  });
  // Cuts one person's connection, the way a network drop would.
  const kick = (name) => { for (const [ws, p] of people) if (p.name === name) ws.terminate(); };
  return { kick, close: () => new Promise((r) => { for (const ws of people.keys()) ws.terminate(); wss.close(() => r()); }), url: `ws://127.0.0.1:${port}` };
}
