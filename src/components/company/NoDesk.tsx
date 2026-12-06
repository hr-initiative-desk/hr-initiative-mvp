"use client";

// A company member who has not been added to any desk yet (F1 part 2).
import AuthControls from "@/components/AuthControls";
import { copy } from "@/ui/copy";
import { companies as cc } from "@/ui/copy/companies";

export default function NoDesk({ accountName, text }: { accountName: string; text?: string }) {
  return (
    <div className="min-h-dvh bg-surface">
      <header className="flex items-center justify-between bg-rail px-5 py-3">
        <p className="font-display text-lg font-bold text-[#D9B45E]">{copy.appName}</p>
        <AuthControls />
      </header>
      <main id="main" className="mx-auto grid w-full max-w-lg gap-2 px-5 py-10" data-testid="company-no-desk">
        <h1 className="font-display text-2xl font-bold text-ink">{accountName}</h1>
        <p className="text-[0.9375rem] text-muted">{text ?? cc.switcher.noDesk}</p>
      </main>
    </div>
  );
}
