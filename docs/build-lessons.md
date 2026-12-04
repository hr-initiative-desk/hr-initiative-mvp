# Build lessons: HR Initiative Desk

Tags: project: hrid · build_type: micro

- BL-001 (G0): `npm i -D vitest` failed with ERESOLVE because create-next-app pins `@types/node@^20` and vitest 5 needs 22 or newer. Fix: `npm i -D vitest @types/node@^22` (matches Node 22 in CI).
- BL-002 (G2): a rebuilt app still served old API output because `pkill -f "next start"` missed the `next-server` child process on port 3100. Fix: `pkill -f next-server` before restarting, then confirm the API output changed before trusting a browser check.
