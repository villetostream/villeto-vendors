/**
 * COMPANY STORE
 * Tracks which tenant-company relationship is currently selected.
 *
 * Replaces the old orgStore/X-Org-Id-header design. Company context now
 * lives in the JWT (companyId claim) — this store just mirrors it in
 * memory for synchronous reads (e.g. building query keys) and persists
 * the *id* to a cookie so a page refresh can restore which company was
 * selected before the auth-init round trip completes.
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { CompanyRelationship } from "@/lib/types";
import Cookies from "js-cookie";
import { subDays } from "date-fns";
import { DateRange } from "react-day-picker";
import { AUTH_COOKIE_NAMES, AUTH_COOKIE_OPTIONS } from "@/lib/constants/auth";

interface CompanyState {
  companies: CompanyRelationship[];
  activeCompanyId: string | null; // = companyId, not vendorId
  activeVendorId: string | null; // company-specific vendor row id — what switch-company takes
  isLoadingCompanies: boolean;
  dateRange: DateRange | undefined;

  setCompanies: (companies: CompanyRelationship[]) => void;
  setActive: (companyId: string, vendorId: string) => void;
  setLoadingCompanies: (loading: boolean) => void;
  setDateRange: (range: DateRange | undefined) => void;
}

function getStoredCompanyId(): string | null {
  if (typeof window === "undefined") return null;
  return Cookies.get(AUTH_COOKIE_NAMES.activeCompanyId) ?? null;
}

export const useCompanyStore = create<CompanyState>()(
  persist(
    (set) => ({
      companies: [],
      activeCompanyId: getStoredCompanyId(),
      activeVendorId: null,
      isLoadingCompanies: true,
      dateRange: {
        from: subDays(new Date(), 30),
        to: new Date(),
      },

      setCompanies: (companies) => set({ companies, isLoadingCompanies: false }),

      setActive: (companyId, vendorId) => {
        Cookies.set(AUTH_COOKIE_NAMES.activeCompanyId, companyId, AUTH_COOKIE_OPTIONS);
        set({ activeCompanyId: companyId, activeVendorId: vendorId });
      },

      setLoadingCompanies: (loading) => set({ isLoadingCompanies: loading }),
      setDateRange: (range) => set({ dateRange: range }),
    }),
    {
      name: "villeto-company",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? sessionStorage : localStorage
      ),
      partialize: (state) => ({
        companies: state.companies,
        activeVendorId: state.activeVendorId,
      }),
    }
  )
);

// ─────────────────────────────────────────────
// QUERY KEYS — namespaced by companyId so switching never leaks cached
// data from one company into another, and so cross-tab company changes
// naturally miss the old cache instead of showing stale data.
// ─────────────────────────────────────────────

export const queryKeys = {
  summary: (companyId: string, filters: { startDate?: string; endDate?: string } = {}) => 
    ["vendor-portal", "summary", companyId, filters] as const,
  // "list" discriminator keeps list queries distinct from detail queries so
  // invalidateQueries({ queryKey: ordersList(id) }) doesn't accidentally
  // trigger a background refetch of the open order detail page.
  ordersList: (companyId: string) => ["vendor-portal", "orders", companyId, "list"] as const,
  orders: (companyId: string, filters = {}) => ["vendor-portal", "orders", companyId, "list", filters] as const,
  order: (companyId: string, id: string) => ["vendor-portal", "orders", companyId, "detail", id] as const,
  orderFulfillmentsReceipts: (companyId: string, id: string) =>
    ["vendor-portal", "orders", companyId, "fulfillments-receipts", id] as const,
  orderDisputesTimeline: (companyId: string, id: string) =>
    ["vendor-portal", "orders", companyId, "disputes-timeline", id] as const,
  fulfillmentExceptionsList: (companyId: string) =>
    ["vendor-portal", "fulfillment-exceptions", companyId, "list"] as const,
  fulfillmentExceptions: (companyId: string, filters = {}) =>
    ["vendor-portal", "fulfillment-exceptions", companyId, "list", filters] as const,
  fulfillmentException: (companyId: string, deliveryReceiptId: string) =>
    ["vendor-portal", "fulfillment-exceptions", companyId, "detail", deliveryReceiptId] as const,
  invoices: (companyId: string, filters = {}) => ["vendor-portal", "invoices", companyId, filters] as const,
  invoice: (companyId: string, id: string) => ["vendor-portal", "invoices", companyId, id] as const,
  profile: (companyId?: string) =>
    companyId
      ? (["vendor-portal", "profile", companyId] as const)
      : (["vendor-portal", "profile"] as const),
  companies: () => ["vendors", "me", "companies"] as const,
  notifications: (companyId: string, filters = {}) =>
    ["vendor-portal", "notifications", companyId, filters] as const,
  unreadCount: (companyId: string) => ["vendor-portal", "notifications", "unread-count", companyId] as const,
  v2Companies: (filters: Record<string, string | number> = {}) => ["vendor-network", "me", "companies", filters] as const,
  v2Company: (companyId: string) => ["vendor-network", "me", "companies", companyId] as const,
  v2Onboarding: (companyId: string) => ["vendor-network", "me", "companies", companyId, "onboarding"] as const,
  v2BankAccounts: () => ["vendor-network", "me", "bank-accounts"] as const,
  v2PaymentTermOptions: (companyId: string, legalEntity?: string) =>
    ["vendor-network", "me", "companies", companyId, "payment-term-options", legalEntity] as const,
  v2PaymentTerms: (filters: Record<string, string | number> = {}, legalEntity?: string) =>
    ["vendor-network", "me", "payment-terms", filters, legalEntity] as const,
  v2PaymentTerm: (paymentTermId: string) =>
    ["vendor-network", "me", "payment-terms", paymentTermId] as const,
  v2Sites: (params: Record<string, any> = {}) =>
    ["vendor-network", "v2", "sites", params] as const,
  v2Site: (siteId: string) =>
    ["vendor-network", "v2", "sites", siteId] as const,
  priceChanges: (companyId: string, purchaseOrderId: string) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId] as const,
  priceChangeEligibility: (companyId: string, purchaseOrderId: string) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId, "eligibility"] as const,
  priceChangeList: (companyId: string, purchaseOrderId: string, page = 1) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId, "list", page] as const,
  priceChangeDetail: (companyId: string, purchaseOrderId: string, requestId: string) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId, "detail", requestId] as const,
};
