import crypto from "node:crypto";
import {
  MAX_BATCH_SIZE,
  TRIAGE_CACHE_MAX,
  TRIAGE_CONCURRENCY,
} from "@/lib/constants";
import type { GeminiClient } from "@/lib/gemini-client";
import { preprocessMessage } from "@/lib/preprocess";
import type { Report } from "@/lib/schema";
import { extractMessage } from "./extractor";
import { fallbackExtract } from "./fallback";
import type { LoadedPrompt } from "./prompt-loader";

/** Bounded in-memory LRU cache keyed by prepared message hash. */
export interface TriageCache {
  get(key: string): Report | undefined;
  set(key: string, value: Report): void;
  clear(): void;
}

/** Dependencies passed to `triageMessages`. */
export interface TriageDeps {
  client: GeminiClient;
  prompt: LoadedPrompt;
  timeoutMs?: number;
  cache?: TriageCache;
}

/** Output of a batch triage run. */
export interface TriageResult {
  reports: Report[];
  usedFallback: boolean;
}

/**
 * Creates an in-memory LRU cache bounded to `maxEntries` entries.
 */
export function createTriageCache(maxEntries = TRIAGE_CACHE_MAX): TriageCache {
  const store = new Map<string, Report>();

  return {
    get(key) {
      const value = store.get(key);
      if (value === undefined) {
        return undefined;
      }
      store.delete(key);
      store.set(key, value);
      return value;
    },
    set(key, value) {
      if (store.has(key)) {
        store.delete(key);
      } else if (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) {
          store.delete(oldestKey);
        }
      }
      store.set(key, value);
    },
    clear() {
      store.clear();
    },
  };
}

const defaultCache = createTriageCache();

function buildCacheKey(preparedText: string, promptVersion: string): string {
  return crypto
    .createHash("sha256")
    .update(`${promptVersion}\0${preparedText}`)
    .digest("hex");
}

function cloneCachedReport(report: Report): Report {
  return {
    ...report,
    id: crypto.randomUUID(),
    resourcesNeeded: [...report.resourcesNeeded],
    evidence: { ...report.evidence },
    flags: [...report.flags],
  };
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  }

  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  return results;
}

/**
 * Preprocesses and triages up to 25 raw messages with bounded concurrency (3),
 * in-memory LRU caching, order preservation, and deterministic fallback on AI failure.
 */
export async function triageMessages(
  rawMessages: readonly string[],
  deps: TriageDeps,
): Promise<TriageResult> {
  if (rawMessages.length > MAX_BATCH_SIZE) {
    throw new Error(`Maximum of ${MAX_BATCH_SIZE} messages allowed per call.`);
  }

  const cache = deps.cache ?? defaultCache;
  const inFlight = new Map<string, Promise<Report>>();
  let usedFallback = false;

  const reports = await mapWithConcurrency(
    rawMessages,
    TRIAGE_CONCURRENCY,
    async (raw) => {
      const prepared = preprocessMessage(raw);
      const cacheKey = buildCacheKey(prepared.text, deps.prompt.version);
      const cached = cache.get(cacheKey);
      if (cached) {
        return cloneCachedReport(cached);
      }

      const existingPromise = inFlight.get(cacheKey);
      if (existingPromise) {
        const shared = await existingPromise;
        return cloneCachedReport(shared);
      }

      const extractionPromise = extractMessage(prepared, {
        client: deps.client,
        prompt: deps.prompt,
        timeoutMs: deps.timeoutMs,
      });
      inFlight.set(cacheKey, extractionPromise);

      try {
        const report = await extractionPromise;
        cache.set(cacheKey, report);
        return report;
      } catch {
        usedFallback = true;
        return fallbackExtract(prepared, deps.prompt.version);
      } finally {
        inFlight.delete(cacheKey);
      }
    },
  );

  return { reports, usedFallback };
}
