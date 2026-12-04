// Which mode the app runs in. Backend mode needs both Convex and Clerk; without them the desk runs on browser storage (demo mode).
export const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";
export const CLERK_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
export const LIVEKIT_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL ?? "";
export const backendMode = Boolean(CONVEX_URL && CLERK_KEY);
