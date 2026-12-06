// R-Tier 2. The slash-command workflows the desk offers over MCP (prompts/mcp-workflows.md). Pure parsing, so tests can read the file.
// A workflow carries instructions only, never data: the tools it names return shared cards, and Convex checks every call.
export type WorkflowArg = { name: string; required: boolean; description: string };
export type Workflow = { name: string; title: string; description: string; args: WorkflowArg[]; body: string };

const MAX_ARG = 200;
/** One line, no control characters, capped: an argument can never add a second instruction block. */
export const cleanArg = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩]/g, " ").replace(/["\u201c\u201d]/g, "'").replace(/\s+/g, " ").trim().slice(0, MAX_ARG);

export function parseWorkflows(md: string): { rules: string; list: Workflow[] } {
  const parts = md.split(/^## (\w+)\s*$/m);
  let rules = "";
  const list: Workflow[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const name = parts[i], section = parts[i + 1].trim();
    if (name === "_rules") { rules = section; continue; }
    const at = section.indexOf("\nBody:");
    if (at < 0) continue;
    const head = section.slice(0, at).split("\n");
    const body = section.slice(at + "\nBody:".length).trim();
    const field = (k: string) => head.find((l) => l.startsWith(`${k}:`))?.slice(k.length + 1).trim() ?? "";
    const args = head.filter((l) => l.startsWith("Arg:")).map((l) => {
      const [n, req, ...d] = l.slice(4).split("|").map((x) => x.trim());
      return { name: n, required: req === "required", description: d.join("|").trim() };
    });
    list.push({ name, title: field("Title"), description: field("Description"), args, body });
  }
  // Fail closed: without the shared rules block no workflow is served.
  const ok = /Never rate, rank or compare people/.test(rules) && /Draft only, not sent\./.test(rules);
  return ok ? { rules, list } : { rules: "", list: [] };
}

/** Fill {{name}} and {{name|default}}; a missing optional value uses its default. */
export function fill(w: Workflow, rules: string, values: Record<string, string | undefined>): string {
  const body = w.body.replace(/\{\{(\w+)(?:\|([^}]*))?\}\}/g, (_m, k: string, d?: string) => {
    const v = values[k] === undefined ? "" : cleanArg(values[k] as string);
    return v || (d ?? "").trim();
  });
  return `${body}\n\n${rules}`;
}
