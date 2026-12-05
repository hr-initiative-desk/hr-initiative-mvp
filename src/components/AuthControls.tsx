"use client";

// Clerk Core 3 dropped <SignedIn>/<SignedOut>; branch on useAuth instead.
import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { copy } from "@/ui/copy";

export default function AuthControls() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return null;
  if (isSignedIn) return <UserButton />;
  return (
    <SignInButton mode="modal">
      <button className="inline-flex min-h-9 items-center rounded-lg border border-laurel bg-laurel px-3 text-sm font-medium text-surface cursor-pointer transition-colors duration-150 hover:border-laurel-ink hover:bg-laurel-ink active:bg-ink/80">{copy.auth.signIn}</button>
    </SignInButton>
  );
}
