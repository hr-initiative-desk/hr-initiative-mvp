# Run the whole app on your computer

Two commands, one switch:

| Command | Site | Database (Convex) | Sign-in (Clerk) | Voice (LiveKit) | AI |
|---|---|---|---|---|---|
| `npm run dev:local` | your computer | your computer | Clerk development instance | your computer, if installed | built-in reader (or your key) |
| `npm run dev:cloud` | your computer | a Convex development deployment in the cloud | Clerk development instance | optional | built-in reader (or your key) |
| Vercel (production) | Vercel | Convex production | as set in Vercel | as set in Vercel | as set in Vercel |

Nothing here changes how Vercel builds or deploys. Production settings stay in the Vercel and Convex dashboards.

## 1. Once: install

```
npm install
brew install livekit      # optional: live audio in the room
```

## 2. Once: settings

Run `npm run dev:local`. The first time it makes `.env.local` from `env/local.env.example` and stops.
Open `.env.local` and paste the two Clerk keys:

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (starts `pk_test_`)
- `CLERK_SECRET_KEY` (starts `sk_test_`)

Ask Mo, or copy them from the Clerk dashboard: **Configure > API keys** on the **development** instance. Never commit them; `.env*` files are ignored by git.
Without the keys the site still runs, as the guest demo only.

## 3. Every day

```
npm run dev:local
```

It starts the local database (the first run downloads it, about a minute), tells it who signs people in, starts voice if LiveKit is installed, then the site.
Open http://localhost:3000 and sign in. Stop everything with Ctrl+C.

- Your data stays on your computer between runs. To look at it: `npx convex dashboard`.
- To test as two people at once, sign in with a second account in a private window or another browser. Clerk development accounts accept test emails such as `ana+clerk_test@example.com` with the code `424242`.
- AI: `AI_PROVIDER=local` uses the free built-in reader. Remove that line and add `ANTHROPIC_API_KEY` (or `OPENAI_API_KEY` and `OPENAI_MODEL`) to use a real model.

## 4. Against a cloud database

```
npm run dev:cloud
```

The first time it makes `.env.cloud` from `env/cloud.env.example`. Fill in the Convex **development** deployment URL and `CONVEX_DEPLOYMENT`, the Clerk keys, and `CONVEX_PRODUCTION_URL` (the production URL, so the script can refuse it).
dev:cloud does not push functions. To run your branch's backend there, also run `npx convex dev` (needs `npx convex login`).

**Safety:** dev:cloud refuses the production database (by `CONVEX_PRODUCTION_URL` or a `prod:` deployment) unless you pass `--allow-prod`. Local runs never write to production.

## Company accounts

`NEXT_PUBLIC_COMPANIES=1` (on in both templates) shows the company screens: create your company, pick a desk, invite people. Without it the app behaves like production today: everyone joins the shared demo desk.

How to try it with two people:
1. Sign in. With no company yet you see **Set up your company**: name it, name the first desk, pick US or EU.
2. Open **Company settings** (under the company name on the left rail). Make an invite link for a desk.
3. Open the link in a private window and sign in as a second person. They join that company and desk.
4. Add a second desk, switch between desks from the rail, or start another company.

Not yet in company mode (they still work on the shared demo desk only, so they are hidden or may not work): the owner panels in Settings (desk rename, reset, team email invites), the Monday brief by email and Slack, calling people from the Live room, and connecting Claude or ChatGPT through the sign-in prompt (connecting with a token in Settings works).

## If something fails

- `The local Convex database did not start`: another copy may be running. Stop it (`pkill -f convex-local-backend`) and try again.
- Signed in but the desk stays on the guest view: the Clerk keys are from a different Clerk app than `CLERK_JWT_ISSUER_DOMAIN`, or that app has no JWT template named `convex` (Clerk: **Configure > JWT templates**).
- Port 3000 busy: stop the other `next dev`.
