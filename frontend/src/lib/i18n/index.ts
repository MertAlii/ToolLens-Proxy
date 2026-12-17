import type { ResolvedLang } from "../types";
import { EN } from "./en";
import { TR, type I18nKey } from "./tr";

export type { I18nKey };

export function translate(lang: ResolvedLang, key: I18nKey): string {
  return lang === "tr" ? TR[key] : EN[key];
}

export function resolveLang(option: "tr" | "en" | "system"): ResolvedLang {
  if (option === "tr" || option === "en") return option;
  if (typeof navigator !== "undefined") {
    const nav = (navigator.language || "en").toLowerCase();
    if (nav.startsWith("tr")) return "tr";
  }
  return "en";
}
