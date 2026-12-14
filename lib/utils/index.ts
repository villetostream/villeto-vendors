import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";


// ─────────────────────────────────────────────
// TAILWIND MERGE
// ─────────────────────────────────────────────
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}


// ─────────────────────────────────────────────
// DATE FORMATTING
// ─────────────────────────────────────────────

export {
  parseLocalDate,
  toIsoDateString,
  isPastCalendarDate,
  resolveAcknowledgePromiseDate,
} from "./dates";


// ─────────────────────────────────────────────
// FUZZY NAME MATCH
// ─────────────────────────────────────────────

export function fuzzyMatchScore(a: string, b: string): number {
  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b(ltd|limited|plc|inc|co|corp|llc|ng)\b/g, "")
      .replace(/[^a-z0-9]/g, "")
      .trim();

  const na = normalize(a);
  const nb = normalize(b);

  if (na === nb) return 100;
  if (na.includes(nb) || nb.includes(na)) return 90;

  const len = Math.max(na.length, nb.length);
  if (len === 0) return 100;
  const dist = levenshtein(na, nb);
  return Math.round(((len - dist) / len) * 100);
}


function levenshtein(a: string, b: string): number {
  const m = a.length,
    n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[m][n];
}


// ─────────────────────────────────────────────
// MISC
// ─────────────────────────────────────────────

export function getInitials(name?: string | null): string {
  return (name ?? "")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}


export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}


export function truncate(str: string, max: number = 30): string {
  return str.length > max ? str.slice(0, max) + "…" : str;
}
export * from "./status";
export * from "./exceptions";
export * from "./receipt-projection";
export * from "./format";
