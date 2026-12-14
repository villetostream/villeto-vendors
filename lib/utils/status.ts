import type { OrderStatus, OrderPriority, InvoiceStatus, InvoicePaymentStatus } from "@/lib/types";
import { ORDER_STATUS_DISPLAY_LABEL } from "@/lib/types";


// ─────────────────────────────────────────────
// STATUS NORMALIZATION
// Backend returns inconsistent casing across endpoints ("Inactive" on
// /vendors/me/companies and /vendor-portal/profile, lowercase elsewhere).
// Flagged with backend as a fix-later item — until then, every comparison
// against vendor `status` MUST go through these helpers, never a raw
// `=== "active"` string check.
// ─────────────────────────────────────────────

export function normalizeStatus(status?: string | null): string {
  return (status ?? "").trim().toLowerCase();
}


export function isStatusActive(status?: string | null): boolean {
  return normalizeStatus(status) === "active";
}


// ─────────────────────────────────────────────
// STATUS HELPERS — PURCHASE ORDERS
// ─────────────────────────────────────────────

export function getOrderStatusConfig(status: OrderStatus) {
  const configs: Record<
    OrderStatus,
    { label: string; color: string; bg: string; border: string }
  > = {
    draft: { label: "Draft", color: "text-gray-600", bg: "bg-gray-100", border: "border-gray-200" },
    issued: { label: "Issued", color: "text-blue-700", bg: "bg-blue-50", border: "border-blue-200" },
    acknowledged: { label: "Acknowledged", color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
    ready_for_delivery: { label: "Ready for delivery", color: "text-purple-700", bg: "bg-purple-50", border: "border-purple-200" },
    partially_delivered: { label: "Partially delivered", color: "text-orange-700", bg: "bg-orange-50", border: "border-orange-200" },
    partially_delivered_with_exceptions: {
      label: "Partially delivered (Exceptions)",
      color: "text-amber-800",
      bg: "bg-amber-50",
      border: "border-amber-200",
    },
    delivered: { label: "Delivered", color: "text-teal-700", bg: "bg-teal-50", border: "border-teal-200" },
    delivered_with_exceptions: {
      label: "Delivered (Exceptions)",
      color: "text-amber-800",
      bg: "bg-amber-50",
      border: "border-amber-200",
    },
    closed: { label: "Closed", color: "text-green-700", bg: "bg-green-50", border: "border-green-200" },
    // Display copy only — backend value/status filter param stays "cancelled".
    cancelled: { label: ORDER_STATUS_DISPLAY_LABEL.cancelled, color: "text-red-700", bg: "bg-red-50", border: "border-red-200" },
  };
  return configs[status] ?? configs.draft;
}


export function getOrderPriorityConfig(priority: OrderPriority) {
  const configs: Record<OrderPriority, { label: string; color: string; bg: string }> = {
    low: { label: "Low", color: "text-green-700", bg: "bg-green-50" },
    medium: { label: "Medium", color: "text-amber-700", bg: "bg-amber-50" },
    urgent: { label: "Urgent", color: "text-red-700", bg: "bg-red-50" },
  };
  return configs[priority] ?? configs.low;
}


// ─────────────────────────────────────────────
// STATUS HELPERS — INVOICES
// ─────────────────────────────────────────────

export function getInvoiceStatusConfig(status: InvoiceStatus) {
  const configs: Record<
    InvoiceStatus,
    { label: string; color: string; bg: string; border: string }
  > = {
    submitted: { label: "Submitted", color: "text-blue-700", bg: "bg-blue-50", border: "border-blue-200" },
    under_review: { label: "Under Review", color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
    approved: { label: "Approved", color: "text-purple-700", bg: "bg-purple-50", border: "border-purple-200" },
    rejected: { label: "Rejected", color: "text-red-700", bg: "bg-red-50", border: "border-red-200" },
    paid: { label: "Paid", color: "text-green-700", bg: "bg-green-50", border: "border-green-200" },
  };
  return configs[status] ?? configs.submitted;
}


export function getInvoicePaymentStatusConfig(status: InvoicePaymentStatus) {
  const configs: Record<InvoicePaymentStatus, { label: string; color: string; bg: string }> = {
    pending: { label: "Pending", color: "text-gray-600", bg: "bg-gray-100" },
    in_progress: { label: "In Progress", color: "text-amber-700", bg: "bg-amber-50" },
    paid: { label: "Paid", color: "text-green-700", bg: "bg-green-50" },
    failed: { label: "Failed", color: "text-red-700", bg: "bg-red-50" },
  };
  return configs[status] ?? configs.pending;
}


// ─────────────────────────────────────────────
// STATUS HELPERS — VENDOR / COMPANY RELATIONSHIP
// Vendor-facing copy deliberately avoids "banned" — see conversation notes.
// A tenant-removed relationship reads as "Access removed", never "Banned".
// ─────────────────────────────────────────────

/**
 * True once the vendor has actually submitted onboarding for the active
 * company. A just-accepted invitation (approvalStatus null, onboardingStatus
 * "invited" / "profile_review" / "in_progress") is NOT submitted — the vendor
 * must go through the wizard instead of landing on /pending.
 */
export function hasSubmittedOnboarding(user?: {
  approvalStatus?: string | null;
  onboardingStatus?: string | null;
} | null): boolean {
  if (!user) return false;
  if (user.approvalStatus) return true;
  const s = (user.onboardingStatus ?? "").toLowerCase();
  return ["submitted", "under_review", "pending_approval", "completed"].includes(s);
}


export function getCompanyStatusConfig(
  rawStatus: string, 
  approvalStatus?: string | null, 
  nextAction?: string | null,
  onboardingStatus?: string | null,
  paymentTermStatus?: string | null
) {
  const status = normalizeStatus(rawStatus);
  const approval = normalizeStatus(approvalStatus);
  const onboarding = (onboardingStatus ?? "").toLowerCase().trim();
  const next = (nextAction ?? "").toLowerCase().trim();
  const paymentTerm = (paymentTermStatus ?? "").toLowerCase().trim();

  const isAwaitingReview =
    onboarding === "submitted" ||
    next === "awaiting_company_review" ||
    approval === "pending" ||
    approval === "under_review";

  if (status === "active") {
    return { label: "Active", color: "text-green-700", bg: "bg-green-50" };
  }
  if (paymentTerm === "rejected") {
    return { label: "Payment terms rejected", color: "text-red-700", bg: "bg-red-50" };
  }
  if (approval === "approved" && status !== "active") {
    return { label: "Setting up payments", color: "text-amber-700", bg: "bg-amber-50" };
  }
  if (approval === "rejected" && isAwaitingReview) {
    return { label: "Under review", color: "text-amber-700", bg: "bg-amber-50" };
  }
  if (approval === "rejected" || status === "rejected") {
    return { label: "Rejected", color: "text-red-700", bg: "bg-red-50" };
  }
  if (isAwaitingReview) {
    return { label: "Under review", color: "text-amber-700", bg: "bg-amber-50" };
  }
  if (status === "suspended") {
    return { label: "Suspended", color: "text-orange-700", bg: "bg-orange-50" };
  }
  if (status === "deactivated" || status === "banned") {
    return { label: "Access removed", color: "text-red-700", bg: "bg-red-50" };
  }
  if (approval === "pending") {
    return { label: "Under review", color: "text-amber-700", bg: "bg-amber-50" };
  }
  if (
    status === "invited" || 
    rawStatus.toLowerCase() === "invited" || 
    nextAction === "accept_invitation" ||
    onboardingStatus === "invited"
  ) {
    return { label: "Invitation Pending", color: "text-orange-700", bg: "bg-orange-50" };
  }
  return { label: "Action required", color: "text-blue-700", bg: "bg-blue-50" };
}