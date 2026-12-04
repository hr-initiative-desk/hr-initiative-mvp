"use client";

// Joins Clerk sign-in to Convex: Convex verifies the Clerk JWT (template "convex") on every call.
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { useAuth } from "@clerk/nextjs";
import { CONVEX_URL } from "@/lib/config";

const client = CONVEX_URL ? new ConvexReactClient(CONVEX_URL) : null;
export const convexClient = client;

export default function ConvexClerk({ children }: { children: React.ReactNode }) {
  if (!client) return <>{children}</>;
  return <ConvexProviderWithClerk client={client} useAuth={useAuth}>{children}</ConvexProviderWithClerk>;
}
