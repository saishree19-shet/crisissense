import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerConfig } from "@/lib/config";
import { MAX_BATCH_SIZE, MAX_MESSAGE_LENGTH } from "@/lib/constants";
import { createGeminiClient, type GeminiClient } from "@/lib/gemini-client";
import { isRateLimited } from "@/lib/rate-limit";
import { loadExtractorPrompt } from "@/pipeline/prompt-loader";
import { triageMessages } from "@/pipeline/triage";

export const runtime = "nodejs";

const TriageRequestSchema = z.object({
  messages: z
    .array(
      z
        .string()
        .min(1)
        .max(MAX_MESSAGE_LENGTH)
        .refine((msg) => msg.trim().length > 0, {
          message: "Message must not be blank.",
        }),
    )
    .min(1)
    .max(MAX_BATCH_SIZE),
});

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstIp = forwarded.split(",")[0]?.trim();
    if (firstIp) {
      return firstIp;
    }
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

function createNoKeyFallbackClient(): GeminiClient {
  return {
    async generate() {
      throw new Error("Gemini client unavailable.");
    },
  };
}

function jsonNoStore(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Handles `POST /api/triage` requests by validating input, enforcing per-IP
 * rate limits, running the triage pipeline, and returning reports with `no-store`.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const ip = getClientIp(request);
  if (isRateLimited(ip)) {
    return jsonNoStore(
      { error: "Rate limit exceeded. Please try again shortly." },
      429,
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonNoStore({ error: "Invalid JSON request body." }, 400);
  }

  const parsed = TriageRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return jsonNoStore(
      {
        error:
          "Invalid request payload. Provide 1 to 25 non-empty messages up to 2000 characters each.",
      },
      400,
    );
  }

  try {
    const config = getServerConfig();
    const prompt = loadExtractorPrompt();
    const client = config.geminiApiKey
      ? createGeminiClient({
          apiKey: config.geminiApiKey,
          model: config.geminiModel,
        })
      : createNoKeyFallbackClient();

    const { reports, usedFallback } = await triageMessages(
      parsed.data.messages,
      {
        client,
        prompt,
        timeoutMs: config.aiTimeoutMs,
      },
    );

    return jsonNoStore(
      {
        reports,
        meta: {
          usedFallback,
          promptVersion: prompt.version,
        },
      },
      200,
    );
  } catch {
    return jsonNoStore({ error: "Unable to process triage request." }, 500);
  }
}
