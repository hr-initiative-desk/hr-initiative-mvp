# Going live on Vercel: step by step

Tags: project: hrid · build_type: micro
For Mo, tonight. About 20 minutes. Keys never go in chat or the repo: you paste each one straight into the dashboard named in the step.

Why this matters: judges need a public link. Building does not wait on any of this.

## 0. Before you start
- Open three tabs: [Vercel](https://vercel.com/new), [Convex dashboard](https://dashboard.convex.dev/), [Clerk dashboard](https://dashboard.clerk.com/).
- We use the Clerk **development** instance (keys start `pk_test_` and `sk_test_`). It works on a `*.vercel.app` address and shows a small "Development mode" badge. A Clerk production instance needs a custom domain, so skip it for the hackathon.

## 1. Let Vercel see the repo
1. In Vercel, go to **Add New > Project**.
2. Under **Import Git Repository**, choose **Adjust GitHub App Permissions** (or **Install**) and pick the `hr-initiative-desk` organization.
3. Choose **Only select repositories > hr-initiative-mvp**, then **Install**.
4. Back in Vercel, click **Import** next to `hr-initiative-mvp`.

## 2. Project settings (on the import screen)
1. Framework Preset: **Next.js** (auto-detected).
2. Open **Build and Output Settings**, turn on the override for **Build Command**, and enter:
   `npx convex deploy --cmd 'npm run build'`
3. Leave Install Command and Output Directory as they are.

## 3. Convex production deploy key
1. In the Convex dashboard, open the project, switch the deployment picker (top left) to **Production** (create it if asked).
2. **Settings > General > Generate Production Deploy Key**. Give it the `deployment:deploy` permission. Copy it.
3. In Vercel, under **Environment Variables**, add `CONVEX_DEPLOY_KEY` = the key. Set Environment to **Production only**.

`npx convex deploy` sets `NEXT_PUBLIC_CONVEX_URL` for the build by itself, so you do not need to add it on Vercel.

## 4. Clerk keys on Vercel
In Clerk: **Configure > API keys** (development instance). In Vercel add, for Production and Preview:
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` = the `pk_test_...` key
- `CLERK_SECRET_KEY` = the `sk_test_...` key

## 5. Tell Convex production who signs people in
1. In the Convex dashboard, still on **Production**, open **Settings > Environment Variables**.
2. Add `CLERK_JWT_ISSUER_DOMAIN` = `https://devoted-fly-6868.clerk.accounts.dev`
3. Check in Clerk: **Configure > JWT templates** has a template named exactly `convex` (it does if sign-in already works on dev).

## 6. Deploy
Click **Deploy**. The build pushes the Convex functions to production, then builds the site. When it finishes you get `https://<name>.vercel.app`.

## 7. Check it (5 minutes)
1. Open the link in a private window. You should see the guest desk with no sign-in wall. Load sample notes, Read notes, approve one.
2. Open **Live room** and **Start taking notes**, type a line, **Send notes to the desk**.
3. Sign in with Clerk. The desk switches to the shared Convex desk ("Signed in as ...").
4. In Clerk, **Configure > Domains** (or Paths): if sign-in redirects fail, add the Vercel URL as an allowed origin.

## Optional, when you are ready to spend
- `ANTHROPIC_API_KEY` on Vercel (Production) turns on Claude. Guests are capped (3 reads an hour per visitor, 100 a day in total, notes up to 8,000 characters), then fall back to the free built-in reader. Set a monthly spend limit in the Anthropic console first; the in-app limits are per server instance, so the console limit is the real cap.
- `OPENAI_API_KEY` and `OPENAI_MODEL` turn on OpenAI. With no Anthropic key, OpenAI is the reader for everyone, guests included (same guest limits). With both keys, guests get Claude and signed-in users can switch.
- ElevenLabs (desk voice): `ELEVENLABS_API_KEY`. Optional: `ELEVENLABS_VOICE_ID` (default Jessica, `cgSgspJ2msm6clMCkdW9`), `ELEVENLABS_MODEL` (default `eleven_v4`; leave unset unless switching back). Do not set these to the old Sarah values, or they override Mo's Dec 6 pick. Without the key the browser voice speaks.
- LiveKit tomorrow: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL`. Until then the room runs notes only.

## If something fails
- Build fails at `convex deploy`: the deploy key is missing, is a dev key, or lacks `deployment:deploy`.
- Signed in but the desk stays on the guest view: `CLERK_JWT_ISSUER_DOMAIN` is missing on the Convex **production** deployment, or the JWT template is not named `convex`.
- Source: Convex, "Using Convex with Vercel" (docs.convex.dev/production/hosting/vercel), checked 2026-12-04.
