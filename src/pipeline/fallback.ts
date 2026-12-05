import crypto from "node:crypto";
import { FLAGS } from "@/lib/flags";
import type { PreparedMessage } from "@/lib/preprocess";
import type { Report } from "@/lib/schema";

const PEOPLE_COUNT_PATTERN = /\b(\d+)\s*(log|people|persons|jon|members?)\b/i;
const CRITICAL_PATTERN =
  /\b(trapped|fase|phas[ae]?|atke|dub(?:e|ne|a)?|drowning|collapsed|unconscious|bleeding)\b/i;
const INJURIES_PATTERN =
  /\b(chot|ghayal|injured|injury|bleeding|fracture|hurt)\b/i;
const BOAT_PATTERN = /\b(boat|nouko|naav|nao)\b/i;
const WATER_PATTERN = /\b(paani|pani|jol|water|flood(?:ed|ing)?|banya|bonna)\b/i;
const MEDICAL_PATTERN = /\b(doctor|ambulance|medicine|dawai|medical|hospital)\b/i;
const FOOD_PATTERN = /\b(khana|khabar|food|ration)\b/i;
const SHELTER_PATTERN = /\b(shelter|ashroy|camp|relief\s+camp)\b/i;
const MEDIUM_PATTERN =
  /\b(stuck|stranded|bijli|electricity|power\s+out|madad|sahajjo|bachao|help)\b/i;
const PEOPLE_CUE_PATTERN =
  /\b(people|persons|log|jon|family|parivar|bacche|children|child|elderly)\b/i;

const HI_LEXICON =
  /\b(paani|pani|ghar|mein|hai|hain|fase|phas[ae]?|atke|dub|chot|ghayal|naav|madad|bachao|log|dawai|khana|bijli)\b/i;
const BN_LEXICON = /\b(jol|nouko|jon|banya|bonna|ashroy|sahajjo|khabar)\b/i;
const EN_LEXICON =
  /\b(trapped|drowning|injured|injury|water|flood|flooded|flooding|boat|people|persons|help|urgent|rescue|medical|food|shelter|stuck|stranded)\b/i;

function detectFallbackLanguage(text: string): Report["language"] {
  const hasHi = HI_LEXICON.test(text) || /[\u0900-\u097F]/.test(text);
  const hasBn = BN_LEXICON.test(text) || /[\u0980-\u09FF]/.test(text);
  const hasEn = EN_LEXICON.test(text);

  const count = Number(hasHi) + Number(hasBn) + Number(hasEn);
  if (count > 1) {
    return "mixed";
  }
  if (hasHi) {
    return "hi";
  }
  if (hasBn) {
    return "bn";
  }
  if (hasEn) {
    return "en";
  }
  return "unknown";
}

function findFirstMatch(text: string, pattern: RegExp): string | null {
  const match = text.match(pattern);
  return match ? match[0] : null;
}

/**
 * Deterministically extracts a conservative triage `Report` without network calls
 * when Gemini is unavailable or fails validation.
 */
export function fallbackExtract(
  prepared: PreparedMessage,
  promptVersion = "v1.0.0",
): Report {
  const text = prepared.text;
  const evidence: Record<string, string> = {};
  const resourcesSet = new Set<string>();
  const resourceSnippets: string[] = [];

  let peopleCount: number | null = null;
  const peopleMatch = text.match(PEOPLE_COUNT_PATTERN);
  if (peopleMatch) {
    const parsedCount = Number.parseInt(peopleMatch[1], 10);
    if (Number.isFinite(parsedCount) && parsedCount >= 0) {
      peopleCount = parsedCount;
      evidence.peopleCount = peopleMatch[0];
    }
  }

  let injuries: string | null = null;
  const injuryMatch = findFirstMatch(text, INJURIES_PATTERN);
  if (injuryMatch) {
    injuries = injuryMatch;
    evidence.injuries = injuryMatch;
    resourcesSet.add("medical_aid");
    resourceSnippets.push(injuryMatch);
  }

  const criticalMatch = findFirstMatch(text, CRITICAL_PATTERN);
  const boatMatch = findFirstMatch(text, BOAT_PATTERN);
  const waterMatch = findFirstMatch(text, WATER_PATTERN);
  const medicalMatch = findFirstMatch(text, MEDICAL_PATTERN);
  const foodMatch = findFirstMatch(text, FOOD_PATTERN);
  const shelterMatch = findFirstMatch(text, SHELTER_PATTERN);
  const mediumMatch = findFirstMatch(text, MEDIUM_PATTERN);

  if (boatMatch) {
    resourcesSet.add("rescue_boat");
    resourceSnippets.push(boatMatch);
  } else if (criticalMatch && waterMatch) {
    resourcesSet.add("rescue_boat");
    resourceSnippets.push(criticalMatch);
  }
  if (medicalMatch) {
    resourcesSet.add("medical_aid");
    resourceSnippets.push(medicalMatch);
  }
  if (foodMatch) {
    resourcesSet.add("food");
    resourceSnippets.push(foodMatch);
  }
  if (shelterMatch) {
    resourcesSet.add("shelter");
    resourceSnippets.push(shelterMatch);
  }

  const resourcesNeeded = Array.from(resourcesSet);
  if (resourcesNeeded.length > 0 && resourceSnippets.length > 0) {
    evidence.resourcesNeeded = resourceSnippets[0];
  }

  const hasPeopleCue = peopleCount !== null || PEOPLE_CUE_PATTERN.test(text);
  const hasAnyKeyword =
    Boolean(criticalMatch) ||
    Boolean(injuryMatch) ||
    Boolean(boatMatch) ||
    Boolean(waterMatch) ||
    Boolean(medicalMatch) ||
    Boolean(foodMatch) ||
    Boolean(shelterMatch) ||
    Boolean(mediumMatch);

  let urgency: Report["urgency"] = "low";
  let confidence = 0.1;
  let reason = "No emergency keywords detected by deterministic fallback.";

  if (criticalMatch) {
    urgency = "critical";
    confidence = 0.3;
    reason = `Critical distress keyword matched ("${criticalMatch}").`;
  } else if ((waterMatch && hasPeopleCue) || injuryMatch) {
    urgency = "high";
    confidence = 0.3;
    reason = "Floodwater with people affected or injury keyword matched.";
  } else if (hasAnyKeyword) {
    urgency = "medium";
    confidence = 0.2;
    reason = "Emergency resource or assistance keyword matched.";
  }

  const flags: string[] = [
    FLAGS.RULES_FALLBACK,
    FLAGS.LOW_CONFIDENCE,
    FLAGS.NEEDS_VERIFICATION,
  ];
  if (prepared.injectionHits.length > 0) {
    flags.push(FLAGS.POSSIBLE_INJECTION);
  }

  return {
    id: crypto.randomUUID(),
    rawText: text,
    language: detectFallbackLanguage(text),
    location: null,
    peopleCount,
    injuries,
    resourcesNeeded,
    urgency,
    confidence,
    reason,
    evidence,
    flags,
    source: "rules_fallback",
    promptVersion,
  };
}
