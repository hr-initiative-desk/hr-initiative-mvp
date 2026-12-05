// R-Tier 1. Extraction output schema, D-003 (docs/contracts/extraction-schema.md section 2).
import { z } from "zod";

export const Status = z.enum(["stated", "missing", "ambiguous"]);
export const DueStatus = z.enum(["stated", "relative_resolved", "relative_unresolved", "missing", "ambiguous"]);
export const SensitivityCategory = z.enum(["individual_employee", "pay", "discipline", "medical", "leave", "investigation", "performance"]);
export const HrFunction = z.enum(["TA", "ON", "TR", "PY", "PD", "ER", "EX", "OPS", "OFF"]);

export const Item = z.object({
  temp_id: z.string(),
  title: z.string().max(90),
  detail: z.string().max(400).nullable(),
  source_quote: z.string().max(400),
  hr_function: HrFunction,
  owner: z.object({ name: z.string().nullable(), status: Status, evidence: z.string().nullable() }),
  due: z.object({ date: z.string().nullable(), raw: z.string().nullable(), status: DueStatus }),
  sensitivity: z.object({
    level: z.enum(["standard", "sealed"]),
    categories: z.array(SensitivityCategory),
    reason: z.string().max(160),
  }),
  rasci: z.object({
    responsible: z.string().nullable(),
    approve: z.string().nullable(),
    consult: z.array(z.string()),
    support: z.array(z.string()),
    inform: z.array(z.string()),
    basis: z.enum(["stated", "inferred"]),
  }),
}).strict();

export const Extraction = z.object({
  schema_version: z.literal("1"),
  meeting: z.object({ title: z.string().max(120), date_stated: z.string().nullable() }).strict(),
  items: z.array(Item).max(40),
  warnings: z.array(z.string()),
}).strict();

export type ExtractionT = z.infer<typeof Extraction>;
export type ItemT = z.infer<typeof Item>;
export type CategoryT = z.infer<typeof SensitivityCategory>;
