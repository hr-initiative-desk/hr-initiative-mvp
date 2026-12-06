# Landing page credit line (on hold)

Mo asked on Dec 6 to take the originator credit off /welcome for now and add it back after Dec 7.

- The text stays in `src/ui/copy/welcome.ts` as `credit`.
- To restore, put this line back in `src/components/welcome/WelcomePage.tsx`, just after the closing band section, where the comment marks the spot:

```tsx
<p className="mb-10 text-center text-sm text-muted" data-testid="welcome-credit">{w.credit}</p>
```

README, LICENSE and CONTRIBUTING keep their credit; only the landing page line is hidden.
