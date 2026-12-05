import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { ExtractionSchema } from "./schema";

/** Arguments passed to a Gemini text generation call. */
export interface GeminiGenerateArgs {
  systemInstruction: string;
  userText: string;
  signal: AbortSignal;
}

/** Abstraction over the Gemini SDK to enable deterministic mock testing. */
export interface GeminiClient {
  generate(args: GeminiGenerateArgs): Promise<string>;
}

/** Configuration for creating a live Gemini API client. */
export interface GeminiClientOptions {
  apiKey: string;
  model: string;
}

function sanitizeJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(sanitizeJsonSchema);
  }
  if (node !== null && typeof node === "object") {
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === "$schema" || key === "propertyNames") {
        continue;
      }
      cleaned[key] = sanitizeJsonSchema(value);
    }
    return cleaned;
  }
  return node;
}

function buildExtractionJsonSchema(): unknown {
  const rawSchema = z.toJSONSchema(ExtractionSchema);
  return sanitizeJsonSchema(rawSchema);
}

/**
 * Creates a live `GeminiClient` backed by `@google/genai` configured for
 * temperature 0 and structured JSON output matching `ExtractionSchema`.
 */
export function createGeminiClient(options: GeminiClientOptions): GeminiClient {
  if (!options.apiKey) {
    throw new Error("Missing Gemini API key configuration.");
  }

  const ai = new GoogleGenAI({ apiKey: options.apiKey });
  const responseJsonSchema = buildExtractionJsonSchema();

  return {
    async generate({ systemInstruction, userText, signal }) {
      const response = await ai.models.generateContent({
        model: options.model,
        contents: userText,
        config: {
          systemInstruction,
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema,
          abortSignal: signal,
        },
      });

      const rawText = response.text;
      if (!rawText || rawText.trim().length === 0) {
        throw new Error("Model returned an empty JSON payload.");
      }
      return rawText;
    },
  };
}
