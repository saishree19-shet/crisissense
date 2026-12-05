import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimiter } from "@/lib/rate-limit";

const mockGenerate = vi.fn();

vi.mock("@/lib/gemini-client", () => ({
  createGeminiClient: () => ({
    generate: mockGenerate,
  }),
}));

import { POST } from "@/app/api/triage/route";

function makeTriageRequest(body: unknown, ip = "203.0.113.10"): Request {
  return new Request("http://localhost/api/triage", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/triage", () => {
  const originalApiKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    resetRateLimiter();
    mockGenerate.mockReset();
    process.env.GEMINI_API_KEY = "test-secret-api-key-do-not-leak";
  });

  afterEach(() => {
    if (originalApiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalApiKey;
    }
  });

  it("returns 400 on invalid JSON or invalid request body", async () => {
    const badJsonRes = await POST(makeTriageRequest("{bad-json"));
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.headers.get("cache-control")).toBe("no-store");

    const emptyRes = await POST(makeTriageRequest({ messages: [] }));
    expect(emptyRes.status).toBe(400);

    const tooLongRes = await POST(
      makeTriageRequest({ messages: ["a".repeat(2001)] }),
    );
    expect(tooLongRes.status).toBe(400);
  });

  it("returns 400 when more than 25 messages are submitted", async () => {
    const messages = Array.from({ length: 26 }, (_, i) => `msg ${i + 1}`);
    const res = await POST(makeTriageRequest({ messages }));

    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("returns 429 after exceeding 10 requests per minute for an IP", async () => {
    mockGenerate.mockResolvedValue(
      JSON.stringify({
        language: "en",
        location: null,
        peopleCount: null,
        injuries: null,
        resourcesNeeded: [],
        urgency: "low",
        confidence: 0.8,
        reason: "Status update.",
        evidence: {},
      }),
    );

    for (let i = 0; i < 10; i += 1) {
      const okRes = await POST(
        makeTriageRequest({ messages: [`Update ${i}`] }, "198.51.100.42"),
      );
      expect(okRes.status).toBe(200);
    }

    const limitedRes = await POST(
      makeTriageRequest({ messages: ["Update 11"] }, "198.51.100.42"),
    );
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get("cache-control")).toBe("no-store");
  });

  it("never leaks the API key in successful or fallback responses", async () => {
    mockGenerate.mockRejectedValue(
      new Error(
        `Upstream error with key ${process.env.GEMINI_API_KEY} and stack trace`,
      ),
    );

    const res = await POST(
      makeTriageRequest({
        messages: ["paani ghar mein bhar gaya hai, 4 log fase hain"],
      }),
    );
    const bodyText = await res.text();
    const json = JSON.parse(bodyText) as {
      reports: Array<{ source: string }>;
      meta: { usedFallback: boolean; promptVersion: string };
    };

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(json.meta.usedFallback).toBe(true);
    expect(json.meta.promptVersion).toBe("1.0.0");
    expect(json.reports[0].source).toBe("rules_fallback");
    expect(bodyText).not.toContain("test-secret-api-key-do-not-leak");
  });
});
