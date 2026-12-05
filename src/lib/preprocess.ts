import { MAX_MESSAGE_LENGTH } from "./constants";
import { detectPromptInjection } from "./injection";
import { redactPii, type PiiCounts } from "./pii";

/** Sanitized incoming message ready for extraction or rule-based fallback. */
export interface PreparedMessage {
  text: string;
  injectionHits: string[];
  piiRedacted: boolean;
  pii: PiiCounts;
  truncated: boolean;
}

// Strip ASCII control chars except tab (\u0009), LF (\u000A), and CR (\u000D).
const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/**
 * Strips disallowed control characters, detects prompt-injection attempts on the
 * original text, masks PII with counts, and truncates by Unicode code points.
 */
export function preprocessMessage(raw: string): PreparedMessage {
  const cleaned = raw.replace(CONTROL_CHAR_PATTERN, "").trim();
  const injectionHits = detectPromptInjection(cleaned);
  const { text: maskedText, redacted, counts } = redactPii(cleaned);

  const codePoints = Array.from(maskedText);
  const truncated = codePoints.length > MAX_MESSAGE_LENGTH;
  const text = truncated
    ? codePoints.slice(0, MAX_MESSAGE_LENGTH).join("")
    : maskedText;

  return {
    text,
    injectionHits,
    piiRedacted: redacted,
    pii: counts,
    truncated,
  };
}
