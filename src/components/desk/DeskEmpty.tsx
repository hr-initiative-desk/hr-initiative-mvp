"use client";
// An empty state that waits for the desk: until the first snapshot lands it shows a quiet loading line,
// so a signed-in desk that is still loading never says "Nothing here yet" for a second or two.
import type { ReactNode } from "react";
import { useDesk } from "@/components/desk/DeskProvider";
import { Empty, Pending } from "@/ui/kit";
import { loading } from "@/ui/copy/loading";

export function DeskEmpty({ children }: { children: ReactNode }) {
  const desk = useDesk();
  return desk.loaded ? <Empty>{children}</Empty> : <Pending>{loading.desk}</Pending>;
}
