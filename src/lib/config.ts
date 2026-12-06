// Which mode the app runs in. Backend mode needs both Convex and Clerk; without them the desk runs on browser storage (demo mode).
export const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
export const CLERK_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const LIVEKIT_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? "";
export const backendMode = Boolean(CONVEX_URL && CLERK_KEY);
/** SaaS company accounts (F1 part 2): each signed-in person works in their own company's desks instead of the shared demo desk. */
export const companiesMode = backendMode && process.env.NEXT_PUBLIC_COMPANIES === "1";
