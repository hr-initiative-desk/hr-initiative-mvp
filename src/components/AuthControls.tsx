"use client";

import { SignInButton, SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import { copy } from "@/ui/copy";

export default function AuthControls() {
  return (
    <>
      <SignedOut>
        <SignInButton mode="modal">
          <button className="inline-flex min-h-9 items-center rounded-lg border border-laurel bg-laurel px-3 text-sm font-medium text-surface">{copy.auth.signIn}</button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <UserButton />
      </SignedIn>
    </>
  );
}
