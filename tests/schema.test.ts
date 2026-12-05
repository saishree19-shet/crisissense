import { describe, expect, it } from "vitest";
import { FLAGS } from "@/lib/flags";
import { Report, ReportSchema, parseReport } from "@/lib/schema";

describe("Report schema and flags", () => {
  it("accepts a valid flood triage report including null unknown fields", () => {
    const validReport = {
      id: "rpt-001",
      rawText:
        "Water rising fast near Haldia Dock Gate 2, 4 people trapped on roof, need boat urgently.",
      language: "en" as const,
      location: "Haldia Dock Gate 2",
      peopleCount: 4,
      injuries: null,
      resourcesNeeded: ["rescue_boat"],
      urgency: "critical" as const,
      confidence: 0.92,
      reason: "Four people trapped by rapidly rising floodwater.",
      evidence: {
        location: "near Haldia Dock Gate 2",
        peopleCount: "4 people trapped on roof",
        resourcesNeeded: "need boat urgently",
      },
      flags: [],
      source: "gemini" as const,
      promptVersion: "1.0.0",
    };

    const parsed = parseReport(validReport);

    expect(parsed).toEqual(validReport);
    expect(parsed.injuries).toBeNull();
    expect(ReportSchema.safeParse(validReport).success).toBe(true);
    expect(Report.safeParse(validReport).success).toBe(true);
    expect(FLAGS.RULES_FALLBACK).toBe("rules_fallback");
  });

  it("rejects out-of-range confidence, invalid source, and undefined nullable fields", () => {
    const invalidReport = {
      id: "rpt-002",
      rawText: "Need help in Sector 5",
      language: "en",
      location: "Sector 5",
      peopleCount: undefined,
      injuries: null,
      resourcesNeeded: [],
      urgency: "high",
      confidence: 1.5,
      reason: "Help requested.",
      evidence: { location: "in Sector 5" },
      flags: [],
      source: "unknown_source",
      promptVersion: "1.0.0",
    };

    expect(ReportSchema.safeParse(invalidReport).success).toBe(false);
  });
});
