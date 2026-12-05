import { describe, expect, it } from "vitest";
import { UNGROUNDED_CONFIDENCE_CAP } from "../src/lib/constants";
import { extractNumbers, groundExtraction, isGrounded } from "../src/lib/grounding";
import type { Extraction } from "../src/lib/schema";

const base = (over: Partial<Extraction> = {}): Extraction => ({
  language: "hi",
  location: null,
  peopleCount: null,
  injuries: null,
  resourcesNeeded: [],
  urgency: "high",
  confidence: 0.9,
  reason: "test",
  evidence: {},
  ...over,
});

describe("isGrounded", () => {
  it("matches ignoring case and extra spaces", () => {
    expect(isGrounded("paani ghar mein bhar", "Paani  ghar mein BHAR gaya")).toBe(true);
  });
  it("rejects snippets that are not in the message", () => {
    expect(isGrounded("Park Street", "help water rising")).toBe(false);
  });
  it("rejects missing or empty snippets", () => {
    expect(isGrounded(undefined, "anything")).toBe(false);
    expect(isGrounded("   ", "anything")).toBe(false);
  });
});

describe("extractNumbers", () => {
  it("reads digits, number words and native-script digits", () => {
    expect(extractNumbers("4 log")).toEqual([4]);
    expect(extractNumbers("char log")).toEqual([4]);
    expect(extractNumbers("४ लोग")).toEqual([4]);
  });
  it("is safe on words like 'constructor'", () => {
    expect(extractNumbers("constructor 3")).toEqual([3]);
  });
});

describe("groundExtraction", () => {
  it("keeps a location that is supported by the message", () => {
    const e = base({ location: "Durgachak", evidence: { location: "Durgachak" } });
    const r = groundExtraction(e, "Durgachak me paani");
    expect(r.extraction.location).toBe("Durgachak");
    expect(r.flags).toEqual([]);
    expect(r.extraction.confidence).toBe(0.9);
  });

  it("nulls an invented location, flags it and caps confidence", () => {
    const e = base({ location: "Park Street", evidence: { location: "Park Street" } });
    const r = groundExtraction(e, "help water rising");
    expect(r.extraction.location).toBeNull();
    expect(r.extraction.evidence.location).toBeUndefined();
    expect(r.flags).toContain("ungrounded_location");
    expect(r.extraction.confidence).toBeLessThanOrEqual(UNGROUNDED_CONFIDENCE_CAP);
  });

  it("nulls a location that has no evidence at all", () => {
    const r = groundExtraction(base({ location: "Haldia" }), "help water rising");
    expect(r.extraction.location).toBeNull();
  });

  it("keeps a people count that matches its snippet", () => {
    const e = base({ peopleCount: 4, evidence: { peopleCount: "4 log fase hain" } });
    expect(groundExtraction(e, "4 log fase hain").extraction.peopleCount).toBe(4);
  });

  it("nulls a people count that was never written in the message", () => {
    const e = base({ peopleCount: 4, evidence: { peopleCount: "4 log" } });
    const r = groundExtraction(e, "log fase hain, bachao");
    expect(r.extraction.peopleCount).toBeNull();
    expect(r.flags).toContain("ungrounded_people_count");
  });

  it("nulls a people count that disagrees with the number in its snippet", () => {
    const e = base({ peopleCount: 4, evidence: { peopleCount: "5 log" } });
    const r = groundExtraction(e, "5 log fase hain");
    expect(r.extraction.peopleCount).toBeNull();
  });

  it("accepts romanized number words and native-script digits", () => {
    const a = base({ peopleCount: 4, evidence: { peopleCount: "char log" } });
    expect(groundExtraction(a, "char log fase hain").extraction.peopleCount).toBe(4);
    const b = base({ peopleCount: 4, evidence: { peopleCount: "४ लोग" } });
    expect(groundExtraction(b, "४ लोग फंसे हैं").extraction.peopleCount).toBe(4);
  });

  it("nulls ungrounded injuries", () => {
    const e = base({ injuries: "broken leg", evidence: { injuries: "broken leg" } });
    const r = groundExtraction(e, "water rising fast");
    expect(r.extraction.injuries).toBeNull();
    expect(r.flags).toContain("ungrounded_injuries");
  });

  it("leaves already-null fields alone and does not mutate the input", () => {
    const e = base();
    const r = groundExtraction(e, "hello");
    expect(r.flags).toEqual([]);
    expect(r.extraction).not.toBe(e);
  });
});
