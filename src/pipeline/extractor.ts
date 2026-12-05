import crypto from "node:crypto";
import { DEFAULT_AI_TIMEOUT_MS, LOW_CONFIDENCE_THRESHOLD } from "@/lib/constants";
import { FLAGS } from "@/lib/flags";
import type { GeminiClient } from "@/lib/gemini-client";
import { groundExtraction } from "@/lib/grounding";
import type { PreparedMessage } from "@/lib/preprocess";
import { ExtractionSchema, type Extraction, type Report } from "@/lib/schema";
import type { LoadedPrompt } from "./prompt-loader";

/** Error categories raised by the Gemini extraction step. */
export type ExtractionErrorCode = "TIMEOUT" | "API_ERROR" | "INVALID_OUTPUT";

/** Typed error thrown when Gemini extraction fails or returns invalid output after retry. */
export class ExtractionError extends Error {
  readonly code: ExtractionErrorCode;

  constructor(code: ExtractionErrorCode, message: string) {
    super(message);
    this.name = "ExtractionError";
    this.code = code;
  }
}

/** Dependencies required to extract a single preprocessed message. */
export interface ExtractorDeps {
  client: GeminiClient;
  prompt: LoadedPrompt;
  timeoutMs?: number;
}

function wrapWithBoundary(text: string): string {
  const token = crypto.randomBytes(3).toString("hex");
  const boundary = `<<<MSG-${token}>>>`;
  return `${boundary}\n${text}\n${boundary}`;
}

function parseModelOutput(rawOutput: string): Extraction | null {
  try {
    const parsedJson: unknown = JSON.parse(rawOutput);
    const validated = ExtractionSchema.safeParse(parsedJson);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

async function generateWithTimeout(
  client: GeminiClient,
  systemInstruction: string,
  userText: string,
  timeoutMs: number,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new Error("Gemini request timed out."));
  }, timeoutMs);

  try {
    return await client.generate({
      systemInstruction,
      userText,
      signal: controller.signal,
    });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new ExtractionError("TIMEOUT", "Extraction timed out.");
    }
    const detail = err instanceof Error ? err.message : "Unknown API error";
    throw new ExtractionError("API_ERROR", `Extraction failed: ${detail}`);
  } finally {
    clearTimeout(timer);
  }
}

function buildFlags(
  groundingFlags: string[],
  injectionHits: string[],
  confidence: number,
): string[] {
  const flagSet = new Set<string>(groundingFlags);
  if (injectionHits.length > 0) {
    flagSet.add(FLAGS.POSSIBLE_INJECTION);
  }
  if (confidence < LOW_CONFIDENCE_THRESHOLD) {
    flagSet.add(FLAGS.LOW_CONFIDENCE);
  }
  if (flagSet.size > 0) {
    flagSet.add(FLAGS.NEEDS_VERIFICATION);
  }
  return Array.from(flagSet);
}

/**
 * Extracts a structured `Report` from a preprocessed message using Gemini,
 * enforcing per-request boundary wrapping, timeout, single-retry schema validation,
 * verbatim grounding, and verification flagging.
 */
export async function extractMessage(
  prepared: PreparedMessage,
  deps: ExtractorDeps,
): Promise<Report> {
  const timeoutMs = deps.timeoutMs ?? DEFAULT_AI_TIMEOUT_MS;
  const wrappedText = wrapWithBoundary(prepared.text);

  let extraction: Extraction | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const rawOutput = await generateWithTimeout(
      deps.client,
      deps.prompt.systemInstruction,
      wrappedText,
      timeoutMs,
    );
    extraction = parseModelOutput(rawOutput);
    if (extraction !== null) {
      break;
    }
  }

  if (extraction === null) {
    throw new ExtractionError(
      "INVALID_OUTPUT",
      "Model returned invalid extraction output after retry.",
    );
  }

  const grounded = groundExtraction(extraction, prepared.text);
  const flags = buildFlags(
    grounded.flags,
    prepared.injectionHits,
    grounded.extraction.confidence,
  );

  return {
    ...grounded.extraction,
    id: crypto.randomUUID(),
    rawText: prepared.text,
    flags,
    source: "gemini",
    promptVersion: deps.prompt.version,
  };
}
