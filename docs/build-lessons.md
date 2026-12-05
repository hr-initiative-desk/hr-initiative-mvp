# Build lessons: HR Initiative Desk

Tags: project: hrid · build_type: micro

- BL-001 (G0): `npm i -D vitest` failed with ERESOLVE because create-next-app pins `@types/node@^20` and vitest 5 needs 22 or newer. Fix: `npm i -D vitest @types/node@^22` (matches Node 22 in CI).
- BL-002 (G2): a rebuilt app still served old API output because `pkill -f "next start"` missed the `next-server` child process on port 3100. Fix: `pkill -f next-server` before restarting, then confirm the API output changed before trusting a browser check.
- BL-003 (G4): with `cacheComponents: true` in next.config, a `GET` route handler that reads no request data is prerendered at build time, so `GET /api/extract` reported the readers from build time and ignored keys added later. Fix: `await connection()` from `next/server` at the top of the handler. Also hit BL-002 again (stale `next-server` on the port).
- BL-004 (mockup parity): an inline SVG with `preserveAspectRatio="none"` and `h-full` inside a grid cell took its height from its width (1021 px instead of 598), so web lines ran past the panel. Fix: give the SVG an explicit `height` attribute. Also: after a squash merge the remote branch keeps the old commits and a force push is refused in auto mode; merge `FETCH_HEAD` with `--ours` on conflicts instead, then check `git diff origin/main` shows only the new work.
- BL-005 (pressure map): a chart sized by ResizeObserver replayed its dot animation (dots caught at opacity 0) when the observer briefly reported width 0, because the SVG unmounted and remounted. Fix: ignore zero widths and keep the last drawing. Also: a full page screenshot resizes the viewport, so check the DOM state, not only the picture, before calling a chart broken.
