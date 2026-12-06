// Builds the pre-filled GitHub issue link for the Feedback dialog. Pure, so it is tested. Free text is capped and URL-encoded.
import { REPO } from "@/ui/copy/legal";

export type FeedbackKind = "bug" | "idea" | "other";
const LABEL: Record<FeedbackKind, string> = { bug: "bug", idea: "enhancement", other: "question" };
const PREFIX: Record<FeedbackKind, string> = { bug: "Bug", idea: "Idea", other: "Feedback" };

export function buildIssueUrl(kind: FeedbackKind, subject: string, detail: string, repo: string = REPO): string {
  const title = `${PREFIX[kind]}: ${subject.trim().replace(/\s+/g, " ").slice(0, 120)}`;
  const body = `${detail.trim().slice(0, 2000)}\n\n_Sent from the in-app Feedback form._`;
  const q = new URLSearchParams({ title, body, labels: LABEL[kind] });
  return `${repo}/issues/new?${q.toString()}`;
}
