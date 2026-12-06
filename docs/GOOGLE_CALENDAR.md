# Google Calendar sync: setup (Dec 6)

The code is in place and switched off. It turns on when three environment variables are set. Only Mo (or whoever owns the Google Cloud project) can create the keys.

What it does once on: in the bell's inbox, "Connect Google Calendar" signs the person in with Google (scope `calendar.events` only). Their open, dated, standard cards go on their primary Google Calendar as all-day events with a popup at 9 AM the day before. When a date changes, a card is done or a card is sealed, the next sync updates or removes the event. Sealed cards are never sent. Tokens live in a sealed, httpOnly cookie for that signed-in person (same vault as the Granola and Tactiq connectors), never in the shared database.

Code: `src/lib/calendar/google.ts` (server), `src/lib/calendar/googleIds.ts` (pure, tested), `src/app/api/calendar/google/*` (routes), `src/components/desk/GoogleCalendar.tsx` (panel and auto sync). `createCalendarEvent()` in `google.ts` adds one timed event (the live room uses it to schedule a room).

## Steps (about 10 minutes)

1. Open https://console.cloud.google.com, and create a project (or pick one), for example "HR Initiative Desk".
2. APIs and Services > Library: search "Google Calendar API" and press Enable.
3. Google Auth Platform (OAuth consent screen):
   - Branding: app name "HR Initiative Desk", your support email.
   - Audience: External. Leave it in Testing, and add each Google account that will try it (up to 100) under Test users.
   - Data access: Add or remove scopes, then add `https://www.googleapis.com/auth/calendar.events`.
4. Clients > Create client > Web application, named "HRID web".
   - Authorized redirect URIs: `https://hr-initiative-mvp.vercel.app/api/calendar/google/callback`, and `http://localhost:3000/api/calendar/google/callback` for local runs. Add any other domain the app runs on.
   - Copy the Client ID and Client secret.
5. In Vercel, under Project > Settings > Environment Variables (Production, plus Preview if you want it), add:
   - `GOOGLE_CLIENT_ID` = the client ID
   - `GOOGLE_CLIENT_SECRET` = the client secret
   - `GOOGLE_CALENDAR_ENABLED` = `1`
   - `CONNECTOR_SECRET` = a long random string. It is optional if `CLERK_SECRET_KEY` is already set, because the vault falls back to it.
6. Redeploy. Open the bell, then Connect Google Calendar. Google shows "Google hasn't verified this app" while the app is in Testing: press Continue.

## Limits while in Testing

- Only the test users from step 3 can connect.
- Google expires refresh tokens after 7 days in Testing mode, so people connect again weekly. Publishing the app removes that limit, but `calendar.events` is a sensitive scope, and publishing needs Google's verification.
- To switch it off, set `GOOGLE_CALENDAR_ENABLED` to `0`. Events already on calendars stay there. People can delete them, or disconnect after a final sync.
