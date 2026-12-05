// Step 2: renders each scene as an animated HTML page and captures it frame by frame (30 fps, 1920 x 1080).
// Animation is driven by setting every animation's currentTime, so frames are exact and repeatable.
// Usage: node frames.mjs [sceneNumber]   (writes .work/frames/<n>/f0001.jpg ...)
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { chromium } from "playwright";

const here = (p) => new URL(p, import.meta.url).pathname;
const timing = JSON.parse(readFileSync(here("./.work/timing.json"), "utf8"));
export const T = { fps: 30, lead: 0.3, tail: 0.4, x: 0.6, firstLead: 0.5, lastTail: 1.6 };
const SHOTS = here("../video/.work/shots/");
const img = (n) => `data:image/png;base64,${readFileSync(SHOTS + n).toString("base64")}`;

export function durations() {
  return timing.map((s, i) => {
    const lead = i === 0 ? T.firstLead : T.lead;
    const tail = i === timing.length - 1 ? T.lastTail : T.tail;
    return { lead, dur: +(lead + s.dur + tail).toFixed(3) };
  });
}

const CSS = `*{margin:0;padding:0;box-sizing:border-box}
body{width:1920px;height:1080px;overflow:hidden;color:#f2eee6;font-family:"Source Sans 3",sans-serif;
background:radial-gradient(ellipse 70% 60% at 50% 42%,#262a31 0%,#17191d 55%,#0e0f12 100%)}
.grid{position:absolute;inset:-80px;background-image:linear-gradient(rgba(217,180,94,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(217,180,94,.05) 1px,transparent 1px);background-size:80px 80px;animation:drift 12s linear both}
.vig{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.55));pointer-events:none}
h1,.serif{font-family:Cinzel,serif;font-weight:700;letter-spacing:.02em}
.gold{color:#d9b45e}.dim{color:#a9a49a}
.kicker{font-size:30px;letter-spacing:.42em;text-transform:uppercase;color:#d9b45e;font-weight:600}
.abs{position:absolute}
.center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.rule{height:2px;width:180px;background:linear-gradient(90deg,transparent,#d9b45e,transparent)}
.up{animation:up .9s cubic-bezier(.2,.7,.2,1) both}
.fade{animation:fade 1s ease both}
.pop{animation:pop .7s cubic-bezier(.2,1.4,.4,1) both}
.grow{animation:grow 1s cubic-bezier(.2,.7,.2,1) both}
.blur{animation:blur 1.4s cubic-bezier(.2,.7,.2,1) both}
.draw{stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1.2s ease both}
.left{animation:left 1s cubic-bezier(.2,.7,.2,1) both}
.rise{animation:rise 1.3s cubic-bezier(.2,.7,.2,1) both}
.glow{animation:glow 1.6s ease-in-out both}
@keyframes drift{from{transform:translate(0,0)}to{transform:translate(-80px,-40px)}}
@keyframes up{from{opacity:0;transform:translateY(40px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
@keyframes grow{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes blur{from{opacity:0;filter:blur(24px);letter-spacing:.3em}to{opacity:1;filter:blur(0);letter-spacing:.04em}}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes left{from{opacity:0;transform:translateX(80px)}to{opacity:1;transform:none}}
@keyframes rise{from{opacity:0;transform:translateY(160px) scale(.96)}to{opacity:1;transform:none}}
@keyframes glow{0%{box-shadow:0 0 0 0 rgba(217,180,94,0)}50%{box-shadow:0 0 0 18px rgba(217,180,94,.25)}100%{box-shadow:0 0 0 6px rgba(217,180,94,.18)}}
.card{background:rgba(242,238,230,.05);border:1px solid rgba(217,180,94,.25);border-radius:20px;backdrop-filter:blur(4px)}`;

const d = (s) => `style="animation-delay:${s.toFixed(2)}s"`;
const dd = (s, extra = "") => `style="animation-delay:${s.toFixed(2)}s;${extra}"`;
// Deterministic pseudo random for particle layouts.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function particles(n, delay) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = rnd() * 1920, y = rnd() * 1080, r = 1 + rnd() * 2.5, o = 0.15 + rnd() * 0.45;
    out += `<circle class="fade" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="#d9b45e" opacity="${o.toFixed(2)}" ${d(delay + rnd() * 1.5)}/>`;
  }
  return `<svg class="abs" width="1920" height="1080">${out}</svg>`;
}

const PERSON = (cx, cy, s = 1) => `<g transform="translate(${cx},${cy}) scale(${s})"><circle r="44" fill="#d9b45e"/><circle cy="-12" r="12" fill="#16181c"/><path d="M-21 22 a21 18 0 0 1 42 0 z" fill="#16181c"/></g>`;

const scenes = {
  open: (at) => `${particles(70, 0)}
<div class="center"><div class="kicker fade" ${d(0.15)}>A look ahead</div>
<h1 class="blur" ${dd(0.35, "font-size:260px;line-height:1.05;margin:30px 0 24px")}>HR<span class="gold">.</span></h1>
<div class="rule grow" ${d(0.7)}></div>
<p class="up" ${dd(at(1), "font-size:54px;margin-top:34px;color:#d7d3cb")}>A few years from now</p></div>`,

  team: (at) => {
    const cx = 1100, cy = 610;
    const humans = [[cx - 150, cy + 70], [cx + 150, cy + 70], [cx, cy - 120]];
    const ai = [];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + 0.2, rr = 330 + (i % 3) * 70;
      ai.push([cx + Math.cos(a) * rr * 1.25, cy + Math.sin(a) * rr * 0.64]);
    }
    let lines = "", nodes = "";
    ai.forEach(([x, y], i) => {
      const [hx, hy] = humans[i % 3];
      lines += `<line class="draw" pathLength="1" x1="${hx}" y1="${hy}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" stroke="#d9b45e" stroke-opacity=".28" stroke-width="1.5" ${d(at(1) + i * 0.04)}/>`;
      if (i > 0) { const [px, py] = ai[i - 1]; lines += `<line class="draw" pathLength="1" x1="${px.toFixed(0)}" y1="${py.toFixed(0)}" x2="${x.toFixed(0)}" y2="${y.toFixed(0)}" stroke="#f2eee6" stroke-opacity=".12" stroke-width="1" ${d(at(1) + 0.3 + i * 0.03)}/>`; }
      nodes += `<g class="pop" style="transform-origin:${x.toFixed(0)}px ${y.toFixed(0)}px;animation-delay:${(at(1) + 0.2 + i * 0.04).toFixed(2)}s"><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="14" fill="#16181c" stroke="#f2eee6" stroke-opacity=".7" stroke-width="2"/><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="5" fill="#f2eee6" opacity=".85"/></g>`;
    });
    const hs = humans.map(([x, y], i) => `<g class="pop" style="transform-origin:${x}px ${y}px;animation-delay:${(0.15 + i * 0.2).toFixed(2)}s">${PERSON(x, y)}</g>`).join("");
    return `${particles(30, 0)}<svg class="abs" width="1920" height="1080">${lines}${nodes}${hs}</svg>
<div class="abs" style="left:110px;top:90px"><div class="kicker fade" ${d(0.1)}>The HR team</div>
<h1 class="up" ${dd(0.25, "font-size:76px;margin-top:14px")}>Three people<span class="gold">.</span></h1>
<p class="up" ${dd(at(1), "font-size:44px;margin-top:10px;color:#d7d3cb")}>One AI back office.</p></div>`;
  },

  backoffice: (at) => {
    const rows = [
      ["Records kept", "Every change logged, every file current", at(0)],
      ["Questions answered", "Policy, benefits and leave, day and night", at(1)],
      ["Follow ups done", "Reminders sent, confirmations collected", at(2)],
    ];
    const cards = rows.map(([t, s, a], i) => `<div class="card left" ${dd(a, `display:flex;align-items:center;gap:34px;padding:34px 44px;margin-bottom:28px`)}>
<div class="pop" ${dd(a + 0.35, "width:72px;height:72px;border-radius:50%;background:#d9b45e;display:flex;align-items:center;justify-content:center;flex:none")}><svg width="40" height="40" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#16181c" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
<div><div class="serif" style="font-size:50px">${t}</div><div style="font-size:32px;color:#bdb8ae;margin-top:4px">${s}</div></div></div>`).join("");
    return `${particles(25, 0)}<div class="abs" style="left:110px;top:170px;width:620px"><div class="kicker fade" ${d(0.05)}>Back office</div>
<h1 class="up" ${dd(0.15, "font-size:86px;line-height:1.08;margin-top:18px")}>Handled<span class="gold">.</span></h1>
<p class="up" ${dd(0.35, "font-size:38px;color:#d7d3cb;margin-top:22px;line-height:1.35")}>The work nobody should do by hand.</p>
<div class="fade" ${dd(at(3), "margin-top:70px")}><div class="serif gold" id="count" style="font-size:96px">0</div><div style="font-size:30px;color:#bdb8ae">tasks this week, no one chasing</div></div></div>
<div class="abs" style="left:820px;top:210px;width:990px">${cards}</div>`;
  },

  human: (at) => `${particles(25, 0)}
<div class="center"><div style="display:flex;gap:60px;align-items:baseline;margin-bottom:56px">
<h1 class="up dim" ${dd(0.1, "font-size:80px")}>AI proposes<span class="gold">.</span></h1>
<h1 class="up" ${dd(at(1), "font-size:80px")}>People decide<span class="gold">.</span></h1></div>
<div class="card rise" ${dd(0.2, "width:1180px;padding:46px 56px;text-align:left")}>
<div class="kicker" style="font-size:24px">Proposal</div>
<div style="font-size:48px;margin:16px 0 10px;font-weight:600">Update the remote work policy for three regions</div>
<div style="font-size:30px;color:#bdb8ae">Drafted from the Dec 3 leadership meeting. Source quoted. Sealed details hidden.</div>
<div style="display:flex;gap:24px;margin-top:38px">
<div class="glow" ${dd(at(1) + 0.2, "background:#d9b45e;color:#16181c;font-weight:700;font-size:34px;padding:18px 44px;border-radius:14px")}>Approve</div>
<div style="border:1px solid rgba(242,238,230,.35);font-size:34px;padding:18px 44px;border-radius:14px;color:#d7d3cb">Reject</div>
<div class="fade" ${dd(at(1) + 0.6, "margin-left:auto;align-self:center;font-size:30px;color:#d9b45e")}>Approved by a person</div></div></div></div>`,

  today: (at) => `${particles(20, 0)}
<div class="abs" style="left:110px;top:70px"><div class="kicker fade" ${d(0.05)}>Where it starts</div>
<h1 class="up" ${dd(0.15, "font-size:82px;margin-top:12px")}>Today<span class="gold">.</span></h1></div>
<div class="abs" style="right:110px;top:110px;display:flex;gap:18px;font-size:30px">
<div class="card up" ${dd(at(1), "padding:12px 26px")}>Meetings in</div>
<div class="card up" ${dd(at(1) + 0.8, "padding:12px 26px")}>Approved actions</div>
<div class="card up" ${dd(at(2), "padding:12px 26px;color:#d9b45e;border-color:#d9b45e")}>Sensitive items sealed</div></div>
<img class="abs rise" src="${img("proposals.png")}" ${dd(0.3, "left:110px;top:270px;width:1240px;border-radius:16px;border:1px solid #3a3428;box-shadow:0 40px 90px rgba(0,0,0,.6)")}>
<img class="abs rise" src="${img("sealed.png")}" ${dd(at(2) - 0.4, "left:640px;top:370px;width:1170px;border-radius:16px;border:2px solid #d9b45e;box-shadow:0 40px 90px rgba(0,0,0,.7)")}>`,

  path: (at) => {
    const stops = [
      ["Today", "Meetings become approved actions", 0.1, false],
      ["Next", "Agent drafts, voice, live connectors", 0.6, false],
      ["Future", "An AI back office. People make the final call.", at(1), true],
    ];
    const xs = [330, 960, 1590];
    const s = stops.map(([t, sub, a, hi], i) => `<div class="abs up" ${dd(a, `left:${xs[i] - 260}px;top:420px;width:520px;text-align:center`)}>
<div class="pop" ${dd(a, `margin:0 auto 40px;width:${hi ? 64 : 44}px;height:${hi ? 64 : 44}px;border-radius:50%;${hi ? "background:#d9b45e;box-shadow:0 0 50px rgba(217,180,94,.7)" : "background:#16181c;border:4px solid #d9b45e"}`)}></div>
<div class="serif ${hi ? "gold" : ""}" style="font-size:${hi ? 72 : 58}px">${t}</div>
<div style="font-size:34px;color:#d7d3cb;margin-top:14px;line-height:1.3">${sub}</div></div>`).join("");
    return `${particles(40, 0)}<div class="abs" style="left:110px;top:90px"><div class="kicker fade" ${d(0.05)}>The path</div></div>
<div class="abs grow" ${dd(0.1, `left:${xs[0]}px;top:${450 + 0}px;width:${xs[1] - xs[0]}px;height:3px;background:#d9b45e;transform-origin:left`)}></div>
<div class="abs grow" ${dd(at(1) - 0.3, `left:${xs[1]}px;top:450px;width:${xs[2] - xs[1]}px;height:3px;background:linear-gradient(90deg,#d9b45e,#f5d98a);transform-origin:left`)}></div>${s}`;
  },

  end: (at) => `${particles(90, 0)}
<div class="center"><h1 class="blur" ${dd(0.1, "font-size:130px;line-height:1.1")}>HR Initiative Desk<span class="gold">.</span></h1>
<div class="rule grow" ${dd(0.6, "margin:40px 0 44px;width:260px")}></div>
<div style="display:flex;gap:40px;font-size:64px;font-family:Cinzel,serif">
<span class="up" ${d(at(1))}>Less paperwork.</span><span class="up gold" ${d(at(2))}>More people.</span></div></div>`,
};

const HEAD = `<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet"><style>${CSS}</style>`;

const only = process.argv[2] ? +process.argv[2] : null;
const D = durations();
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [i, sc] of timing.entries()) {
    if (only && only !== i + 1) continue;
    const { lead, dur } = D[i];
    const at = (k) => lead + sc.marks[k];
    const body = scenes[sc.id](at);
    await page.setContent(`<html><head>${HEAD}</head><body><div class="grid"></div>${body}<div class="vig"></div></body></html>`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const dir = here(`./.work/frames/${i + 1}/`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const n = Math.round(dur * T.fps);
    const countAt = sc.id === "backoffice" ? at(3) : null;
    for (let f = 0; f < n; f++) {
      const t = f / T.fps;
      await page.evaluate(([ms, c]) => {
        for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; }
        const el = document.getElementById("count");
        if (el && c !== null) { const p = Math.min(1, Math.max(0, (ms / 1000 - c) / 1.0)); const e = 1 - Math.pow(1 - p, 3); el.textContent = Math.round(2418 * e).toLocaleString("en-US"); }
      }, [t * 1000, countAt]);
      await page.screenshot({ path: `${dir}f${String(f + 1).padStart(4, "0")}.jpg`, type: "jpeg", quality: 93 });
    }
    console.log(`scene ${i + 1} ${sc.id}: ${n} frames (${dur}s)`);
  }
} finally {
  await browser.close();
}
