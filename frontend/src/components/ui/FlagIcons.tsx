import type { LangOption } from "../../lib/types";

export interface LanguageEntry {
  code: LangOption;
  short: string;
  labelTr: string;
  labelEn: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageEntry[] = [
  { code: "tr", short: "TR", labelTr: "Türkçe", labelEn: "Türkçe" },
  { code: "en", short: "EN", labelTr: "English", labelEn: "English" },
  { code: "system", short: "AUTO", labelTr: "Sistem", labelEn: "System" },
];

export function FlagIcon({ code, size = 16 }: { code: LangOption | string; size?: number }) {
  const h = Math.round(size * 0.72);

  if (code === "tr") {
    return (
      <svg
        width={size}
        height={h}
        viewBox="0 0 28 20"
        className="shrink-0 rounded-[3px]"
        aria-hidden="true"
      >
        <rect width="28" height="20" fill="#E30A17" />
        <circle cx="11.2" cy="10" r="5" fill="#FFFFFF" />
        <circle cx="12.5" cy="10" r="4" fill="#E30A17" />
        <polygon
          points="16.4,10 18.8,10.78 17.3,8.74 17.3,11.26 18.8,9.22"
          fill="#FFFFFF"
          transform="rotate(-18 17.6 10)"
        />
      </svg>
    );
  }

  if (code === "en") {
    return (
      <svg
        width={size}
        height={h}
        viewBox="0 0 28 20"
        className="shrink-0 rounded-[3px]"
        aria-hidden="true"
      >
        <rect width="28" height="20" fill="#012169" />
        <path d="M0 0 L28 20 M28 0 L0 20" stroke="#FFFFFF" strokeWidth="3.6" />
        <path d="M0 0 L28 20 M28 0 L0 20" stroke="#C8102E" strokeWidth="1.6" />
        <path d="M14 0 V20 M0 10 H28" stroke="#FFFFFF" strokeWidth="5.6" />
        <path d="M14 0 V20 M0 10 H28" stroke="#C8102E" strokeWidth="3.2" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      className="shrink-0"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="7.5" />
      <ellipse cx="10" cy="10" rx="3.4" ry="7.5" />
      <path d="M2.8 10h14.4M4.2 6.2h11.6M4.2 13.8h11.6" />
    </svg>
  );
}
