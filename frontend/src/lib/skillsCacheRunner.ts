import { api } from "./api";
import { streamSkillsDiscover, type SkillAiMode, type SkillScanProgress } from "./skillsStream";
import type { SkillArtifactItem, SkillDiscoverResponse } from "./types";

export function makeInitialSkillsProgress(): SkillScanProgress {
  return {
    stage: "discovering",
    percent: 4,
    total: 0,
    current: 0,
    cached_count: 0,
    safe_count: 0,
    risky_count: 0,
    fp_cleared: 0,
    item_name: "",
    item_kind: "",
    message_tr: "Yerel skill, eklenti, hook ve kural dosyaları aranıyor…",
    message_en: "Discovering local skill, plugin, hook, and rule files…",
  };
}

export async function runSkillsStreamWithFallback(
  opts: { force: boolean; aiMode: SkillAiMode },
  signal: AbortSignal,
  onProgress: (ev: SkillScanProgress) => void,
  onItem: (updated: SkillArtifactItem) => void,
): Promise<SkillDiscoverResponse | null> {
  try {
    return await streamSkillsDiscover(
      { refresh: true, force: opts.force, ai_mode: opts.aiMode },
      { onProgress, onItem },
      signal,
    );
  } catch (err) {
    if ((err as Error)?.name === "AbortError") return null;
    try {
      return await api.discoverSkills({ refresh: true, force: opts.force });
    } catch {
      return null;
    }
  }
}
