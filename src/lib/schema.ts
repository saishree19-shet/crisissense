import { z } from "zod";

/**
 * Supported message language classifications for incoming emergency reports.
 */
export const ReportLanguage = z.enum(["en", "hi", "bn", "mixed", "unknown"]);

/**
 * Triage urgency levels assigned to an emergency report.
 */
export const ReportUrgency = z.enum(["critical", "high", "medium", "low"]);

/**
 * Source pipeline that produced a triage report.
 */
export const ReportSource = z.enum(["gemini", "rules_fallback"]);

/**
 * Zod schema for the structured fields produced by the Extractor before server enrichment.
 * Unknown scalar fields must be explicitly represented as `null`.
 */
export const ExtractionSchema = z.object({
  language: ReportLanguage,
  location: z.string().min(1).nullable(),
  peopleCount: z.number().int().nonnegative().nullable(),
  injuries: z.string().min(1).nullable(),
  resourcesNeeded: z.array(z.string().min(1)),
  urgency: ReportUrgency,
  confidence: z.number().min(0).max(1),
  reason: z.string().min(1),
  evidence: z.record(z.string(), z.string()),
});

export type Extraction = z.infer<typeof ExtractionSchema>;

/**
 * Zod schema for a complete emergency triage report returned by the pipeline and API.
 */
export const ReportSchema = ExtractionSchema.extend({
  id: z.string().min(1),
  rawText: z.string().min(1),
  flags: z.array(z.string().min(1)),
  source: ReportSource,
  promptVersion: z.string().min(1),
});

export const Report = ReportSchema;
export type Report = z.infer<typeof ReportSchema>;

/**
 * Validates and parses an unknown value as a complete `Report`.
 * Throws a ZodError if validation fails.
 */
export function parseReport(input: unknown): Report {
  return ReportSchema.parse(input);
}
