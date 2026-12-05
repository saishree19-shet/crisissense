import { describe, expect, it, vi } from "vitest";
import { FLAGS } from "@/lib/flags";
import type { GeminiClient } from "@/lib/gemini-client";
import { loadExtractorPrompt } from "@/pipeline/prompt-loader";
import { createTriageCache, triageMessages } from "@/pipeline/triage";

const TEST_PROMPT = {
  version: "1.0.0",
  systemInstruction: "Test system instruction",
};

describe("loadExtractorPrompt", () => {
  it("loads version and systemInstruction without caller notes", () => {
    const loaded = loadExtractorPrompt();

    expect(loaded.version).toBe("1.0.0");
    expect(loaded.systemInstruction).toContain("## System instruction");
    expect(loaded.systemInstruction).toContain("## Examples");
    expect(loaded.systemInstruction).not.toContain("Caller notes");
  });
});

describe("triageMessages", () => {
  it("falls back when Gemini throws and preserves input order", async () => {
    const generate = vi
      .fn<GeminiClient["generate"]>()
      .mockImplementation(async ({ userText }) => {
        if (userText.includes("first message")) {
          throw new Error("Simulated API failure");
        }
        return JSON.stringify({
          language: "en",
          location: null,
          peopleCount: null,
          injuries: null,
          resourcesNeeded: [],
          urgency: "low",
          confidence: 0.85,
          reason: "Second message processed normally.",
          evidence: {},
        });
      });

    const result = await triageMessages(
      [
        "first message: paani ghar mein bhar gaya hai, 4 log fase hain",
        "second message: power restored in ward 3",
      ],
      {
        client: { generate },
        prompt: TEST_PROMPT,
        cache: createTriageCache(),
      },
    );

    expect(result.usedFallback).toBe(true);
    expect(result.reports).toHaveLength(2);
    expect(result.reports[0].source).toBe("rules_fallback");
    expect(result.reports[0].rawText).toContain("first message");
    expect(result.reports[0].flags).toContain(FLAGS.RULES_FALLBACK);
    expect(result.reports[1].source).toBe("gemini");
    expect(result.reports[1].rawText).toContain("second message");
  });

  it("uses the LRU cache for identical messages so Gemini is called once", async () => {
    const generate = vi.fn<GeminiClient["generate"]>().mockResolvedValue(
      JSON.stringify({
        language: "en",
        location: "Ward 4",
        peopleCount: 3,
        injuries: null,
        resourcesNeeded: ["rescue_boat"],
        urgency: "critical",
        confidence: 0.9,
        reason: "Three trapped in Ward 4.",
        evidence: {
          location: "Ward 4",
          peopleCount: "3 people",
          resourcesNeeded: "need boat",
        },
      }),
    );

    const cache = createTriageCache();
    const message = "Ward 4 flooded, 3 people trapped, need boat";

    const firstRun = await triageMessages([message, message], {
      client: { generate },
      prompt: TEST_PROMPT,
      cache,
    });
    const secondRun = await triageMessages([message], {
      client: { generate },
      prompt: TEST_PROMPT,
      cache,
    });

    expect(generate).toHaveBeenCalledTimes(1);
    expect(firstRun.reports).toHaveLength(2);
    expect(secondRun.reports).toHaveLength(1);
    expect(firstRun.usedFallback).toBe(false);
    expect(secondRun.usedFallback).toBe(false);
  });
});
