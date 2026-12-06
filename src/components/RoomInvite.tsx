"use client";

// Invite to the room: pick teammates and send them "join the room". The popover opens beside the button and the result shows in
// the same place. On a real desk the invite goes to signed-in members (onSend does the sending); on the demo it is a sample.
import { useEffect, useRef, useState } from "react";
import { Send, UserPlus } from "lucide-react";
import { Button, Chip } from "@/ui/kit";
import { roomInvite as t } from "@/ui/copy/roomInvite";

export type Invitee = { id: string; name: string };

export default function RoomInvite({ people, sample, onSend, after }: { people: Invitee[]; sample: boolean; onSend: (ids: string[], email: boolean) => Promise<boolean | string | number>; after?: string | null }) {
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(true);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  // Escape or a press outside closes the picker, and focus goes back to the button.
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector<HTMLButtonElement>("button")?.focus(); } };
    const down = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("keydown", key); window.addEventListener("pointerdown", down);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", down); };
  }, [open]);

  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  async function send() {
    const ids = [...picked];
    if (!ids.length || busy) return;
    setBusy(true);
    const names = people.filter((p) => picked.has(p.id)).map((p) => p.name).join(", ");
    const res = await onSend(ids, !sample && email).catch(() => false);
    // true or a number is success; a number also says how many were emailed. A string is a reason it failed.
    const ok = res === true || typeof res === "number";
    setBusy(false);
    setSaid(ok ? { ok, text: sample ? t.sampleSent(names) : `${t.sent(names)}${typeof res === "number" && email ? ` ${t.emailed(res, ids.length)}` : ""}` } : { ok, text: typeof res === "string" ? res : sample ? t.sampleAlready : t.failed });
    if (ok) { setOpen(false); setPicked(new Set()); }
  }

  return (
    <div ref={box} className="relative">
      <Button icon={UserPlus} onClick={() => { setOpen(!open); setSaid(null); }} aria-expanded={open} aria-controls="room-invite-pick" data-testid="room-invite">{t.button}</Button>
      {open ? (
        <div id="room-invite-pick" role="group" aria-labelledby="room-invite-title" className="absolute left-0 top-12 z-30 w-[min(320px,calc(100vw-48px))] rounded-xl border border-line-strong bg-raised p-3 shadow-2">
          <p id="room-invite-title" className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">{t.pickTitle}{sample ? <Chip tone="warn">{t.sampleTag}</Chip> : null}</p>
          <p className="mt-0.5 text-xs text-muted">{t.pickHint}</p>
          {people.length ? (
            <ul className="mt-2 grid max-h-64 gap-1 overflow-y-auto">
              {people.map((p) => (
                <li key={p.id}>
                  <label className="flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2 text-sm text-ink hover:bg-stone">
                    <input type="checkbox" className="size-4 accent-[var(--color-laurel)]" checked={picked.has(p.id)} onChange={() => toggle(p.id)} />
                    {p.name}
                  </label>
                </li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">{t.none}</p>}
          <Button variant="primary" icon={Send} className="mt-2 w-full" disabled={!picked.size || busy} onClick={send} data-testid="room-invite-send">{t.send(picked.size || 1)}</Button>
          {!sample ? (
            <label className="mt-2 flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1 text-sm text-ink">
              <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-laurel)]" checked={email} onChange={(e) => setEmail(e.target.checked)} data-testid="room-invite-email" />
              <span>{t.email}<span className="block text-xs text-muted">{t.emailHint}</span></span>
            </label>
          ) : null}
        </div>
      ) : null}
      {said ? <p role="status" className={`mt-2 text-sm ${said.ok ? "text-ok" : "text-porphyry"}`}>{said.text}{said.ok && after ? ` ${after}` : ""}</p> : null}
    </div>
  );
}
