/** Maximum allowed length of a single incoming triage message. */
export const MAX_MESSAGE_LENGTH = 2000;

/** Maximum number of messages accepted in a single triage batch. */
export const MAX_BATCH_SIZE = 25;

/** Maximum number of concurrent message extractions per triage request. */
export const TRIAGE_CONCURRENCY = 3;

/** Maximum number of processed reports kept in the in-memory LRU cache. */
export const TRIAGE_CACHE_MAX = 500;

/** Maximum API requests allowed per IP within a rate-limit window. */
export const RATE_LIMIT_MAX_REQUESTS = 10;

/** Sliding/fixed rate-limit window duration in milliseconds (1 minute). */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/** Confidence threshold below which a report is flagged as low confidence. */
export const LOW_CONFIDENCE_THRESHOLD = 0.5;

/** Maximum confidence permitted when any extracted field fails grounding. */
export const UNGROUNDED_CONFIDENCE_CAP = 0.5;

/** Default Gemini model identifier used by the Extractor. */
export const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash";

/** Default timeout in milliseconds for a single Gemini extraction call. */
export const DEFAULT_AI_TIMEOUT_MS = 12_000;

/** Relative path to the active Extractor prompt template. */
export const EXTRACTOR_PROMPT_PATH = "prompts/extractor/v1.0.0.md";
