// Finds layout overflow on the current page: the page itself wider than the window, any element or line of text that pokes past
// the right or left edge of the box that holds it (the "rows escape their card" bug), and, at phone widths, tap targets under
// 44 px. Overflow inside a box that scrolls or clips on purpose (a board that scrolls sideways) does not count; neither do fixed
// or absolutely placed pieces (badges, glows, popovers place themselves). Mark a deliberate bleed with data-overflow-ok.
// Used by scripts/e2e-overflow.mjs. Runs in the browser through page.evaluate.
export function findOverflow({ touch = false, tolerance = 1 } = {}) {
  const vw = document.documentElement.clientWidth;
  const out = { pageWide: Math.max(0, document.documentElement.scrollWidth - vw), escapes: [], small: [] };
  const clipsX = (el) => /(hidden|auto|scroll|clip)/.test(getComputedStyle(el).overflowX);
  const shown = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility === "hidden" || s.opacity === "0") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const okZone = (el) => !!el.closest("[data-overflow-ok], [aria-hidden=true], .sr-only, svg, canvas, video");
  const name = (el) => {
    const parts = [];
    for (let n = el; n && n !== document.body && parts.length < 4; n = n.parentElement) {
      let p = n.tagName.toLowerCase();
      if (n.id) p += `#${n.id}`;
      const tid = n.getAttribute("data-testid"); if (tid) p += `[data-testid=${tid}]`;
      const cls = typeof n.className === "string" ? n.className.split(/\s+/).filter(Boolean).slice(0, 3).join(".") : "";
      if (cls && !n.id && !tid) p += `.${cls}`;
      parts.unshift(p);
      if (n.id) break;
    }
    return parts.join(" > ");
  };
  const text = (el) => (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60);
  // The inside edge of the parent: its border box minus its borders (running into the padding is fine; past the border is not).
  const inner = (p) => {
    const r = p.getBoundingClientRect(); const s = getComputedStyle(p);
    return { left: r.left + parseFloat(s.borderLeftWidth), right: r.right - parseFloat(s.borderRightWidth) };
  };
  // Is any box between el and the page clipping or scrolling sideways? Then the overflow is contained on purpose (or cut, which
  // the clipping box itself reports when it is the one escaping).
  const contained = (el) => { for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (clipsX(n)) return true; return false; };

  const seen = new Set();
  for (const el of document.body.querySelectorAll("*")) {
    if (!shown(el) || okZone(el)) continue;
    const s = getComputedStyle(el);
    if (s.position === "fixed" || s.position === "absolute") continue;
    // A display: contents parent has no box of its own; measure against the nearest one that does.
    let p = el.parentElement;
    while (p && p !== document.body && getComputedStyle(p).display === "contents") p = p.parentElement;
    if (!p || p === document.documentElement) continue;
    if (clipsX(p)) continue;
    const r = el.getBoundingClientRect(); const b = inner(p);
    // A negative margin is a deliberate bleed (a hit area that reaches into the gutter): allow exactly that much.
    const bleedL = Math.max(0, -parseFloat(s.marginLeft)), bleedR = Math.max(0, -parseFloat(s.marginRight));
    const over = Math.max(r.right - b.right - bleedR, b.left - r.left - bleedL, r.right - vw, -r.left);
    if (over > tolerance && !contained(el)) {
      // Report the outermost escaping box only: its children ride along with it.
      let parentReported = false;
      for (let n = el.parentElement; n; n = n.parentElement) if (seen.has(n)) { parentReported = true; break; }
      seen.add(el);
      if (!parentReported) out.escapes.push({ where: name(el), text: text(el), over: Math.round(over), w: Math.round(r.width), parentW: Math.round(b.right - b.left) });
    }
  }
  // Lines of text wider than their box (a long word or a nowrap label).
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const p = t.parentElement; if (!p || !t.textContent.trim() || !shown(p) || okZone(p)) continue;
    const ps = getComputedStyle(p);
    if (clipsX(p) || ps.textOverflow === "ellipsis" || ps.position === "fixed" || ps.position === "absolute" || contained(p)) continue;
    let reported = false; for (let n = p; n; n = n.parentElement) if (seen.has(n)) { reported = true; break; }
    if (reported) continue;
    const range = document.createRange(); range.selectNodeContents(t);
    const r = range.getBoundingClientRect(); const b = inner(p);
    const over = Math.max(r.right - b.right, b.left - r.left, r.right - vw);
    if (over > tolerance + 1) { seen.add(p); out.escapes.push({ where: `${name(p)} (text)`, text: t.textContent.trim().slice(0, 60), over: Math.round(over), w: Math.round(r.width), parentW: Math.round(b.right - b.left) }); }
  }
  if (touch) {
    for (const el of document.body.querySelectorAll("button, [role=button], select, summary, a[href], input:not([type=checkbox]):not([type=radio]):not([type=hidden])")) {
      // Chart bars share the chart width on purpose (see globals.css); the chart is one tab stop driven by arrow keys.
      if (!shown(el) || okZone(el) || el.classList.contains("chart-bar") || el.closest("p, li > span, .prose")) continue;
      if (el.tagName === "A" && getComputedStyle(el).display === "inline") continue;
      const r = el.getBoundingClientRect();
      if (r.height < 43.5 || r.width < 43.5) out.small.push({ where: name(el), text: text(el) || el.getAttribute("aria-label") || "", w: Math.round(r.width), h: Math.round(r.height) });
    }
  }
  return out;
}
