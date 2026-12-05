// The room's connection, behind one small interface so the screen does not care what carries it.
// In the app it is always LiveKit: the server signs a token whose identity is the person's Clerk user id, so every line is tied to a
// verified person. A second carrier exists only for automated tests: a plain WebSocket relay on localhost, chosen at build time by
// NEXT_PUBLIC_ROOM_TEST_RELAY. Vercel never sets it, and it is ignored unless it points at localhost, so the live site cannot use it.
import { Room as LkRoom, RoomEvent, type Participant, type RemoteParticipant } from "livekit-client";
import { MAX_LINE, clean } from "./transcript";

export type Peer = { id: string; name: string; speaking: boolean; mine: boolean; micOn: boolean };
export type Handlers = {
  onPeers: (peers: Peer[]) => void;
  onLine: (from: { id: string; name: string }, text: string) => void;
  onPresence: (kind: "joined" | "left", name: string) => void;
  onDropped: () => void;
};
export type RoomLink = {
  me: { id: string; name: string };
  setMic: (on: boolean) => Promise<void>;
  micOn: () => boolean;
  send: (text: string) => Promise<void>;
  leave: () => Promise<void>;
};

const enc = new TextEncoder();
const dec = new TextDecoder();

/** Reads one notes message; anything malformed or empty is dropped. */
export function readNote(raw: string): string | null {
  try {
    const { text } = JSON.parse(raw) as { text?: unknown };
    if (typeof text !== "string") return null;
    const t = clean(text).slice(0, MAX_LINE);
    return t || null;
  } catch { return null; }
}

/** The test relay URL, only when it is a localhost WebSocket. */
export function testRelay(v: string | undefined = process.env.NEXT_PUBLIC_ROOM_TEST_RELAY): string | null {
  if (!v) return null;
  try {
    const u = new URL(v);
    return (u.protocol === "ws:" || u.protocol === "wss:") && (u.hostname === "localhost" || u.hostname === "127.0.0.1") ? u.toString() : null;
  } catch { return null; }
}

export async function connectLiveKit(url: string, token: string, h: Handlers): Promise<RoomLink> {
  const room = new LkRoom({ adaptiveStream: true, dynacast: true });
  const list = () => {
    const all: Participant[] = [room.localParticipant, ...Array.from(room.remoteParticipants.values())];
    h.onPeers(all.map((p) => ({ id: p.identity, name: p.name || p.identity, speaking: p.isSpeaking, mine: p === room.localParticipant, micOn: p.isMicrophoneEnabled })));
  };
  room
    .on(RoomEvent.ParticipantConnected, (p) => { list(); h.onPresence("joined", p.name || p.identity); })
    .on(RoomEvent.ParticipantDisconnected, (p) => { list(); h.onPresence("left", p.name || p.identity); })
    .on(RoomEvent.ActiveSpeakersChanged, list)
    .on(RoomEvent.TrackMuted, list)
    .on(RoomEvent.TrackUnmuted, list)
    .on(RoomEvent.TrackPublished, list)
    .on(RoomEvent.TrackUnpublished, list)
    .on(RoomEvent.LocalTrackPublished, list)
    .on(RoomEvent.LocalTrackUnpublished, list)
    .on(RoomEvent.DataReceived, (payload: Uint8Array, p?: RemoteParticipant, _k?: unknown, topic?: string) => {
      if (topic !== "notes" || !p) return;
      const text = readNote(dec.decode(payload));
      if (text) h.onLine({ id: p.identity, name: p.name || p.identity }, text);
    });
  try { await room.connect(url, token); } catch (e) { void room.disconnect(); throw e; }
  // Only after a good connect, so a failed join never reports a drop. A Leave also fires this; the room ignores it once it has let go.
  room.on(RoomEvent.Disconnected, () => h.onDropped());
  const me = room.localParticipant;
  list();
  return {
    me: { id: me.identity, name: me.name || me.identity },
    setMic: async (on) => { await me.setMicrophoneEnabled(on); list(); },
    micOn: () => me.isMicrophoneEnabled,
    send: async (text) => { await me.publishData(enc.encode(JSON.stringify({ text })), { reliable: true, topic: "notes" }); },
    leave: async () => { await room.disconnect(); },
  };
}

/** Test carrier. The relay (scripts/room-relay.mjs) trusts the identity in the token, which is why it only runs on localhost. */
export function connectTestRelay(url: string, token: string, h: Handlers): Promise<RoomLink> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(token)}`);
    let me = { id: "", name: "" };
    let mic = false;
    let ready = false;
    ws.onerror = () => { if (!ready) reject(new Error("relay")); };
    ws.onclose = () => { if (ready) h.onDropped(); else reject(new Error("relay")); };
    ws.onmessage = (ev) => {
      let m: { t: string; me?: { id: string; name: string }; peers?: Omit<Peer, "mine">[]; from?: { id: string; name: string }; text?: string; name?: string };
      try { m = JSON.parse(String(ev.data)); } catch { return; }
      if (m.t === "welcome" && m.me) { me = m.me; ready = true; resolve(link); }
      if (m.t === "peers" && m.peers) h.onPeers(m.peers.map((p) => ({ ...p, mine: p.id === me.id })));
      if (m.t === "note" && m.from && m.from.id !== me.id) { const text = readNote(JSON.stringify({ text: m.text })); if (text) h.onLine(m.from, text); }
      if ((m.t === "joined" || m.t === "left") && m.name) h.onPresence(m.t, m.name);
    };
    const link: RoomLink = {
      get me() { return me; },
      setMic: async (on) => { mic = on; ws.send(JSON.stringify({ t: "mic", on })); },
      micOn: () => mic,
      send: async (text) => { ws.send(JSON.stringify({ t: "note", text })); },
      leave: async () => { ws.close(); },
    };
  });
}
