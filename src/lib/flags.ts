/**
 * Standardized triage review and quality flags attached to extracted reports.
 */
export const FLAGS = {
  POSSIBLE_INJECTION: "possible_injection",
  LOW_CONFIDENCE: "low_confidence",
  NEEDS_VERIFICATION: "needs_verification",
  RULES_FALLBACK: "rules_fallback",
  UNGROUNDED_LOCATION: "ungrounded_location",
  UNGROUNDED_PEOPLE_COUNT: "ungrounded_people_count",
  UNGROUNDED_INJURIES: "ungrounded_injuries",
  UNGROUNDED_RESOURCES: "ungrounded_resources",
  PII_REDACTED: "pii_redacted",
} as const;

export type Flag = (typeof FLAGS)[keyof typeof FLAGS];
