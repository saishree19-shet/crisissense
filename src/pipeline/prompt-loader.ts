import fs from "node:fs";
import path from "node:path";
import { EXTRACTOR_PROMPT_PATH } from "@/lib/constants";

/** Parsed Extractor prompt metadata and combined model instruction text. */
export interface LoadedPrompt {
  version: string;
  systemInstruction: string;
}

const promptCache = new Map<string, LoadedPrompt>();

function parseFrontMatterVersion(raw: string): { version: string; body: string } {
  const normalized = raw.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) {
    throw new Error("Extractor prompt is missing YAML front matter.");
  }

  const frontMatter = match[1];
  const body = match[2];
  const versionMatch = frontMatter.match(/^version:\s*["']?([^"'\n]+)["']?\s*$/m);
  if (!versionMatch || !versionMatch[1].trim()) {
    throw new Error("Extractor prompt front matter is missing a version.");
  }

  return {
    version: versionMatch[1].trim(),
    body,
  };
}

function extractSections(body: string, wantedHeadings: readonly string[]): string {
  const wanted = new Set(wantedHeadings.map((h) => h.toLowerCase()));
  const sections = body.split(/^##\s+/m).slice(1);
  const collected: string[] = [];

  for (const section of sections) {
    const newlineIdx = section.indexOf("\n");
    const heading = (newlineIdx === -1 ? section : section.slice(0, newlineIdx)).trim();
    if (wanted.has(heading.toLowerCase())) {
      collected.push(`## ${section.trim()}`);
    }
  }

  if (collected.length === 0) {
    throw new Error("Extractor prompt is missing required instruction sections.");
  }

  return collected.join("\n\n");
}

/**
 * Loads the Extractor prompt markdown from disk, returning its front-matter version
 * and the combined "System instruction" and "Examples" sections (excluding caller notes).
 */
export function loadExtractorPrompt(
  promptPath: string = path.join(process.cwd(), EXTRACTOR_PROMPT_PATH),
): LoadedPrompt {
  const cached = promptCache.get(promptPath);
  if (cached) {
    return cached;
  }

  const raw = fs.readFileSync(promptPath, "utf8");
  const { version, body } = parseFrontMatterVersion(raw);
  const systemInstruction = extractSections(body, [
    "System instruction",
    "Examples",
  ]);

  const loaded: LoadedPrompt = { version, systemInstruction };
  promptCache.set(promptPath, loaded);
  return loaded;
}
