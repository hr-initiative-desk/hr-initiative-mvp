"use client";

// The company and desk you are in, on the rail (F1 part 2). Renders nothing unless company accounts are on and signed in.
import Link from "next/link";
import { Building2 } from "lucide-react";
import { useDesk } from "@/components/desk/DeskProvider";
import { companies as cc } from "@/ui/copy/companies";

export default function CompanySwitcher({ compact = false }: { compact?: boolean }) {
  const desk = useDesk();
  const co = desk.live?.company;
  if (!co) return null;
  const select = "min-h-9 w-full min-w-0 cursor-pointer rounded-lg border border-[#2E3239] bg-rail px-2 text-sm text-on-rail hover:bg-rail-hover";
  return (
    <div className={compact ? "flex flex-wrap items-center gap-2" : "grid gap-1.5 px-1"} data-testid="company-switcher">
      <p className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-on-rail" data-testid="company-name">
        <Building2 size={15} aria-hidden className="shrink-0 text-[#D9B45E]" /><span className="truncate">{co.accountName}</span>
      </p>
      <label className={compact ? "flex min-w-0 items-center gap-1.5 text-xs text-on-rail-muted" : "grid gap-1 text-xs text-on-rail-muted"}>
        <span className={compact ? "sr-only" : ""}>{cc.switcher.desk}</span>
        <select className={select} value={desk.live?.workspaceId ?? ""} onChange={(e) => co.switchDesk(e.target.value)} data-testid="desk-select">
          {co.desks.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <Link href="/company" className="text-xs font-semibold text-on-rail-muted underline-offset-2 hover:text-on-rail hover:underline" data-testid="company-manage">{cc.switcher.manage}</Link>
    </div>
  );
}
