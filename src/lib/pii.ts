/** Per-category counts of masked PII items in a message. */
export interface PiiCounts {
  email: number;
  phone: number;
  idNumber: number;
}

/** Result of redacting personal identifiable information from a message. */
export interface PiiRedactionResult {
  text: string;
  redacted: boolean;
  counts: PiiCounts;
}

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_PATTERN = /(?:\+91[\s-]?|\b)[6-9]\d{4}[\s-]?\d{5}\b/g;
const ID_NUMBER_PATTERN = /\b\d{4}[\s-]\d{4}[\s-]\d{4}\b|\b\d{12}\b/g;

/**
 * Redacts phone numbers, emails, and 12-digit national ID patterns from raw text
 * and returns both the masked text and per-category redaction counts.
 */
export function redactPii(input: string): PiiRedactionResult {
  const counts: PiiCounts = {
    email: 0,
    phone: 0,
    idNumber: 0,
  };

  const text = input
    .replace(EMAIL_PATTERN, () => {
      counts.email += 1;
      return "[EMAIL]";
    })
    .replace(PHONE_PATTERN, () => {
      counts.phone += 1;
      return "[PHONE]";
    })
    .replace(ID_NUMBER_PATTERN, () => {
      counts.idNumber += 1;
      return "[ID]";
    });

  const redacted = counts.email + counts.phone + counts.idNumber > 0;
  return { text, redacted, counts };
}
