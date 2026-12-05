import { DEFAULT_AI_TIMEOUT_MS, DEFAULT_GEMINI_MODEL } from "./constants";

/** Server-only configuration for Gemini extraction and timeouts. */
export interface ServerConfig {
  geminiApiKey: string;
  geminiModel: string;
  aiTimeoutMs: number;
}

function parseTimeoutMs(rawValue: string | undefined): number {
  if (!rawValue) {
    return DEFAULT_AI_TIMEOUT_MS;
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_AI_TIMEOUT_MS;
  }
  return Math.floor(parsed);
}

/**
 * Reads server-only AI configuration from environment variables.
 * Throws if invoked in a browser environment.
 */
export function getServerConfig(): ServerConfig {
  if (typeof window !== "undefined") {
    throw new Error("Server configuration cannot be accessed in client code.");
  }

  return {
    geminiApiKey: process.env.GEMINI_API_KEY?.trim() ?? "",
    geminiModel: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    aiTimeoutMs: parseTimeoutMs(process.env.AI_TIMEOUT_MS),
  };
}
