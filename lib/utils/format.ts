import { parseISO } from "date-fns";


// ─────────────────────────────────────────────
// CURRENCY FORMATTING
// ─────────────────────────────────────────────

export function formatCurrency(amount: number, currency: string): string {
  if (currency === "NGN") {
    return `₦${amount.toLocaleString("en-NG", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}


export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? parseISO(dateStr) : new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" });
}


export function formatDateTime(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}


/** Relative time for notification lists, e.g. "5m ago", "3d ago". */
export function formatRelativeTime(dateStr?: string | null): string {
  if (!dateStr) return "—";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "—";
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return formatDate(dateStr);
}


const INVARIANT_UOMS = new Set([
  "kg",
  "g",
  "mg",
  "lbs",
  "oz",
  "ml",
  "cl",
  "m",
  "cm",
  "mm",
  "km",
  "ft",
  "sqm",
  "sqft",
  "lot",
  "dozen",
  "gb",
  "tb",
  "mb",
  "kb",
  "kwh",
]);


const COUNTABLE_SINGULAR_UOMS = new Set([
  "unit",
  "piece",
  "item",
  "set",
  "pair",
  "pack",
  "package",
  "carton",
  "case",
  "pallet",
  "bundle",
  "roll",
  "sheet",
  "bag",
  "bottle",
  "can",
  "drum",
  "container",
  "kit",
  "ton",
  "liter",
  "gallon",
  "barrel",
  "meter",
  "yard",
  "hour",
  "day",
  "week",
  "month",
  "year",
  "service",
  "license",
  "session",
  "project",
  "ream",
  "spool",
  "man-day",
  "metric-ton",
]);


/**
 * Returns the unit of measure label for a given quantity (e.g., "unit" / "units",
 * "license" / "licenses", "kg" / "kg", or any custom unit string).
 */
export function formatUomLabel(count: number, uom?: string | null): string {
  const raw = (uom ?? "").trim();
  if (!raw) return count === 1 ? "unit" : "units";
  const lower = raw.toLowerCase();
  if (count === 1 || INVARIANT_UOMS.has(lower)) return raw;
  if (lower === "box") return raw[0] === "B" ? "Boxes" : "boxes";
  if (lower === "inch") return raw[0] === "I" ? "Inches" : "inches";
  if (COUNTABLE_SINGULAR_UOMS.has(lower)) return `${raw}s`;
  return raw;
}


/**
 * Formats a quantity alongside its unit of measure (e.g., "10 units", "25 licenses", "1 service", "50 kg").
 */
export function formatQtyWithUom(count: number, uom?: string | null): string {
  return `${count} ${formatUomLabel(count, uom)}`;
}


/**
 * Returns a human-friendly string for a count of units (e.g. "1 unit", "4 units").
 */
export function pluralizeUnits(count: number, unit = "unit"): string {
  const safeCount = Number.isFinite(count) ? count : 0;
  return `${safeCount} ${unit}${safeCount === 1 ? "" : "s"}`;
}