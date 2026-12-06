# Monday brief by email

An owner of the desk can have the Monday brief emailed every Monday at 8 AM in their own time zone.

## Where it lives
- Settings, panel "Email the Monday brief" (`src/components/desk/BriefEmailPanel.tsx`, words in `src/ui/copy/briefEmail.ts`).
- Rules and sending: `convex/briefMail.ts` (contract B1 to B7). Schedule: `convex/crons.ts`, hourly at minute 2 UTC.
- The email itself: `src/lib/brief/email.ts` (rules E1 to E4). The Settings preview runs the same builder, so the preview is what goes out.
- Unsubscribe page: `/api/brief/unsubscribe?t=...` (`src/lib/brief/unsubscribe.ts`). Opening the link only shows a button; pressing it (or a mail app's one-click unsubscribe) turns the email off.

## Red lines
- Shared cards only: sealed items are never read, and anything the sensitivity net flags is left out and only counted.
- Never ranks, rates or scores a person.
- Nothing is emailed until an owner types an address and turns it on. One address, the one they typed.
- An address that turned the email off from its own link cannot be switched back on by an owner; only that person, signed in with that email.
- The log keeps counts, the address and the outcome, never card text.

## Turning on real delivery
Without `RESEND_API_KEY` on the Convex deployment every send is a dry run: the email is built and logged as "Dry run, not delivered".
1. Make an API key at resend.com (free plan: 3,000 emails a month, 100 a day).
2. Convex dashboard, the production deployment, Settings, Environment Variables: add `RESEND_API_KEY` with that key.
3. Until a domain is verified in Resend, mail can only go to the email address that owns the Resend account, from `onboarding@resend.dev`.
   To send to anyone else, verify a domain in Resend and set `BRIEF_FROM` on Convex, for example `HR Initiative Desk <brief@yourdomain.com>`.
Optional: `SITE_URL` on Convex if the app moves off https://hr-initiative-mvp.vercel.app (used for the desk and unsubscribe links).

## Slack
Settings, panel "Post the Monday brief to Slack" (`src/components/desk/BriefSlackPanel.tsx`). Rules: `convex/briefSlack.ts` (K1 to K7); the message: `src/lib/brief/slack.ts` (S1 to S3).
- An owner makes a Slack app with an incoming webhook for one channel (steps are in the panel) and pastes the link. Only `https://hooks.slack.com/services/...` links are accepted.
- The link is a secret: kept in Convex, never sent back to the browser (the panel shows the last 4 characters).
- Same cards, same schedule (Monday 8 to 11 AM owner time, hourly cron at minute 3), Post one now (3 an hour), Turn off, history.
- Card text is escaped for Slack, so a title can never become a link or an @channel mention.
- If Slack says the link was removed (404 or 410), the desk turns the Slack post off.

## Why email, and not Slack or WhatsApp first
- Email: one key, works from the Convex cron, no app review. Done here.
- Slack: an incoming webhook URL per channel is easy, but a webhook URL is a secret per workspace; the next step would be a "Post to Slack" field next to the address.
- WhatsApp: the Business API needs a Meta business account, a verified number and pre-approved message templates. Not a hackathon job.
- Claude: the desk's MCP server already has `monday_brief` and the `monday_email` workflow, so a scheduled Claude task can pull it without any of this.
