import { UNGROUNDED_CONFIDENCE_CAP } from "./constants";
import { FLAGS } from "./flags";
import type { Extraction } from "./schema";

/** Result of checking extracted fields against verbatim source evidence. */
export interface GroundingResult {
  extraction: Extraction;
  flags: string[];
}

const NUMBER_WORDS = new Map<string, number>([
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
  ["ek", 1],
  ["dui", 2],
  ["teen", 3],
  ["tin", 3],
  ["char", 4],
  ["paanch", 5],
  ["panch", 5],
  ["chhe", 6],
  ["chhoy", 6],
  ["choy", 6],
  ["saat", 7],
  ["aath", 8],
  ["aat", 8],
  ["nau", 9],
  ["noy", 9],
  ["das", 10],
  ["dosh", 10],
]);

function normalizeForMatch(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function normalizeNativeDigits(value: string): string {
  let out = "";
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (code !== undefined && code >= 0x0966 && code <= 0x096f) {
      out += String(code - 0x0966);
    } else if (code !== undefined && code >= 0x09e6 && code <= 0x09ef) {
      out += String(code - 0x09e6);
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Checks whether an evidence `snippet` appears in `rawText` ignoring case and extra whitespace.
 */
export function isGrounded(snippet: string | undefined, rawText: string): boolean {
  if (!snippet) {
    return false;
  }
  const normalizedSnippet = normalizeForMatch(snippet);
  if (normalizedSnippet.length === 0) {
    return false;
  }
  return normalizeForMatch(rawText).includes(normalizedSnippet);
}

/**
 * Extracts numeric values from digits, Devanagari/Bengali numerals, and supported
 * English/romanized Hindi-Bengali number words using a prototype-safe `Map`.
 */
export function extractNumbers(text: string): number[] {
  const asciiText = normalizeNativeDigits(text);
  const tokens = asciiText.match(/\d+|[a-z]+/gi) ?? [];
  const numbers: number[] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      numbers.push(Number.parseInt(token, 10));
      continue;
    }
    const wordValue = NUMBER_WORDS.get(token.toLowerCase());
    if (wordValue !== undefined) {
      numbers.push(wordValue);
    }
  }

  return numbers;
}

/**
 * Verifies that every claimed extraction field has a verbatim snippet in `rawText`
 * (and that `peopleCount` matches a number in its own snippet). Ungrounded fields are
 * cleared to `null` (or `[]` for resources), flagged, and confidence is capped.
 */
export function groundExtraction(
  extraction: Extraction,
  rawText: string,
): GroundingResult {
  const flags: string[] = [];
  const nextEvidence: Record<string, string> = {};

  for (const [field, snippet] of Object.entries(extraction.evidence)) {
    if (isGrounded(snippet, rawText)) {
      nextEvidence[field] = snippet;
    }
  }

  let location = extraction.location;
  if (location !== null && !isGrounded(nextEvidence.location, rawText)) {
    location = null;
    delete nextEvidence.location;
    flags.push(FLAGS.UNGROUNDED_LOCATION);
  }

  let peopleCount = extraction.peopleCount;
  if (peopleCount !== null) {
    const snippet = nextEvidence.peopleCount;
    const hasMatchingNumber =
      isGrounded(snippet, rawText) && extractNumbers(snippet).includes(peopleCount);
    if (!hasMatchingNumber) {
      peopleCount = null;
      delete nextEvidence.peopleCount;
      flags.push(FLAGS.UNGROUNDED_PEOPLE_COUNT);
    }
  }

  let injuries = extraction.injuries;
  if (injuries !== null && !isGrounded(nextEvidence.injuries, rawText)) {
    injuries = null;
    delete nextEvidence.injuries;
    flags.push(FLAGS.UNGROUNDED_INJURIES);
  }

  let resourcesNeeded = extraction.resourcesNeeded;
  if (
    resourcesNeeded.length > 0 &&
    !isGrounded(nextEvidence.resourcesNeeded, rawText)
  ) {
    resourcesNeeded = [];
    delete nextEvidence.resourcesNeeded;
    flags.push(FLAGS.UNGROUNDED_RESOURCES);
  }

  const confidence =
    flags.length > 0
      ? Math.min(extraction.confidence, UNGROUNDED_CONFIDENCE_CAP)
      : extraction.confidence;

  return {
    extraction: {
      ...extraction,
      location,
      peopleCount,
      injuries,
      resourcesNeeded,
      confidence,
      evidence: nextEvidence,
    },
    flags,
  };
}
