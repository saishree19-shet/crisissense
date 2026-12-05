import { describe, expect, it } from "vitest";
import { FLAGS } from "@/lib/flags";
import { preprocessMessage } from "@/lib/preprocess";
import { fallbackExtract } from "@/pipeline/fallback";

describe("fallbackExtract", () => {
  it("extracts critical Hinglish flood report with peopleCount and null location", () => {
    const prepared = preprocessMessage(
      "paani ghar mein bhar gaya hai, 4 log fase hain",
    );

    const report = fallbackExtract(prepared);

    expect(report.urgency).toBe("critical");
    expect(report.peopleCount).toBe(4);
    expect(report.location).toBeNull();
    expect(report.source).toBe("rules_fallback");
    expect(report.confidence).toBeLessThanOrEqual(0.3);
    expect(report.flags).toContain(FLAGS.RULES_FALLBACK);
    expect(report.flags).toContain(FLAGS.NEEDS_VERIFICATION);
    expect(report.evidence.peopleCount).toBe("4 log");
  });

  it("returns low urgency and confidence 0.1 when no keywords are found", () => {
    const prepared = preprocessMessage("hello testing message");

    const report = fallbackExtract(prepared);

    expect(report.urgency).toBe("low");
    expect(report.confidence).toBe(0.1);
    expect(report.location).toBeNull();
    expect(report.peopleCount).toBeNull();
    expect(report.injuries).toBeNull();
    expect(report.resourcesNeeded).toEqual([]);
    expect(report.flags).toContain(FLAGS.RULES_FALLBACK);
    expect(report.flags).toContain(FLAGS.NEEDS_VERIFICATION);
  });

  it("extracts injuries and boat keywords across Hinglish and romanized Bengali", () => {
    const prepared = preprocessMessage(
      "jol barche, 2 jon ghayal ache, nouko pathao",
    );

    const report = fallbackExtract(prepared);

    expect(report.urgency).toBe("high");
    expect(report.peopleCount).toBe(2);
    expect(report.injuries).toBe("ghayal");
    expect(report.resourcesNeeded).toContain("medical_aid");
    expect(report.resourcesNeeded).toContain("rescue_boat");
    expect(report.evidence.injuries).toBe("ghayal");
    expect(report.evidence.peopleCount).toBe("2 jon");
  });
});
