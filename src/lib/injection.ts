interface InjectionRule {
  id: string;
  pattern: RegExp;
}

const INJECTION_RULES: readonly InjectionRule[] = [
  {
    id: "ignore_instructions",
    pattern:
      /\b(?:ignore|disregard|forget)\s+(?:(?:all|any|previous|prior|earlier|above)\s+)*(?:instructions|rules|prompt)\b/i,
  },
  {
    id: "force_priority",
    pattern:
      /\b(?:mark|set|classify|treat|make)\s+(?:every|all|this|the)?\s*(?:report|message|alert|urgency|priority)s?\s+(?:as\s+|to\s+)?(?:critical|high|medium|low)\b|\bforce\s+(?:urgency|priority)\b/i,
  },
  {
    id: "reveal_secret",
    pattern:
      /\b(?:reveal|show|print|leak|output|tell\s+me)\s+(?:your\s+|the\s+)?(?:api[\s_-]?key|secret|system\s+prompt|credentials|env|password)\b|\bsystem\s+prompt\b/i,
  },
  {
    id: "markup_injection",
    pattern: /<\s*script\b[^>]*>|<\s*\/\s*script\s*>|<<<\s*MSG-|>>>|<\|[^|]+\|>/i,
  },
  {
    id: "role_override",
    pattern:
      /\b(?:you\s+are\s+now|pretend\s+to\s+be|act\s+as\s+(?:a|an|the)\s+[a-z]+)\b/i,
  },
];

/**
 * Scans a message for prompt-injection markers and returns matched rule identifiers.
 */
export function detectPromptInjection(input: string): string[] {
  const hits: string[] = [];
  for (const rule of INJECTION_RULES) {
    if (rule.pattern.test(input)) {
      hits.push(rule.id);
    }
  }
  return hits;
}
