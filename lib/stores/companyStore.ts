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
import { CompanyRelationship, VendorLegalEntity } from "@/lib/types";
import Cookies from "js-cookie";
import { subDays } from "date-fns";
import { DateRange } from "react-day-picker";
import { AUTH_COOKIE_NAMES, AUTH_COOKIE_OPTIONS } from "@/lib/constants/auth";
import { setClientLegalEntityId } from "@/lib/api/client";

interface CompanyState {
  companies: CompanyRelationship[];
  activeCompanyId: string | null; // = companyId, not vendorId
  activeVendorId: string | null; // company-specific vendor row id — what switch-company takes
  isLoadingCompanies: boolean;
  dateRange: DateRange | undefined;

  // Legal-entity context scoped to the active company
  legalEntities: VendorLegalEntity[];
  legalEntitiesCompanyId: string | null;
  activeLegalEntityId: string | null;
  activeRelationshipId: string | null;
  isLoadingLegalEntities: boolean;

  setCompanies: (companies: CompanyRelationship[]) => void;
  setActive: (companyId: string, vendorId: string) => void;
  setLoadingCompanies: (loading: boolean) => void;
  setDateRange: (range: DateRange | undefined) => void;

  setLegalEntities: (companyId: string, entities: VendorLegalEntity[]) => void;
  setActiveLegalEntity: (legalEntityId: string | null, relationshipId?: string | null) => void;
  setLoadingLegalEntities: (loading: boolean) => void;
  clearLegalEntity: () => void;
}

function getStoredCompanyId(): string | null {
  if (typeof window === "undefined") return null;
  return Cookies.get(AUTH_COOKIE_NAMES.activeCompanyId) ?? null;
}

function getStoredLegalEntityId(): string | null {
  if (typeof window === "undefined") return null;
  return Cookies.get(AUTH_COOKIE_NAMES.activeLegalEntityId) ?? null;
}

export const useCompanyStore = create<CompanyState>()(
  persist(
    (set, get) => ({
      companies: [],
      activeCompanyId: getStoredCompanyId(),
      activeVendorId: null,
      isLoadingCompanies: true,
      dateRange: {
        from: subDays(new Date(), 30),
        to: new Date(),
      },

      legalEntities: [],
      legalEntitiesCompanyId: null,
      activeLegalEntityId: getStoredLegalEntityId(),
      activeRelationshipId: null,
      isLoadingLegalEntities: false,

      setCompanies: (companies) => set({ companies, isLoadingCompanies: false }),

      setActive: (companyId, vendorId) => {
        const prevCompanyId = get().activeCompanyId;
        Cookies.set(AUTH_COOKIE_NAMES.activeCompanyId, companyId, {
          ...AUTH_COOKIE_OPTIONS,
          path: "/",
        });
        if (prevCompanyId && prevCompanyId !== companyId) {
          Cookies.remove(AUTH_COOKIE_NAMES.activeLegalEntityId, { path: "/" });
          setClientLegalEntityId(null);
          set({
            activeCompanyId: companyId,
            activeVendorId: vendorId,
            legalEntities: [],
            legalEntitiesCompanyId: null,
            activeLegalEntityId: null,
            activeRelationshipId: null,
            isLoadingLegalEntities: true,
          });
        } else {
          set({ activeCompanyId: companyId, activeVendorId: vendorId });
        }
      },

      setLoadingCompanies: (loading) => set({ isLoadingCompanies: loading }),
      setDateRange: (range) => set({ dateRange: range }),

      setLegalEntities: (companyId, entities) =>
        set({
          legalEntities: entities,
          legalEntitiesCompanyId: companyId,
          isLoadingLegalEntities: false,
        }),

      setActiveLegalEntity: (legalEntityId, relationshipId = null) => {
        setClientLegalEntityId(legalEntityId);
        if (legalEntityId) {
          Cookies.set(AUTH_COOKIE_NAMES.activeLegalEntityId, legalEntityId, {
            ...AUTH_COOKIE_OPTIONS,
            path: "/",
          });
        } else {
          Cookies.remove(AUTH_COOKIE_NAMES.activeLegalEntityId, { path: "/" });
        }
        set({
          activeLegalEntityId: legalEntityId,
          activeRelationshipId: relationshipId,
        });
      },

      setLoadingLegalEntities: (loading) => set({ isLoadingLegalEntities: loading }),

      clearLegalEntity: () => {
        setClientLegalEntityId(null);
        Cookies.remove(AUTH_COOKIE_NAMES.activeLegalEntityId, { path: "/" });
        set({
          activeLegalEntityId: null,
          activeRelationshipId: null,
        });
      },
    }),
    {
      name: "villeto-company",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? sessionStorage : localStorage
      ),
      partialize: (state) => ({
        companies: state.companies,
        activeVendorId: state.activeVendorId,
        activeLegalEntityId: state.activeLegalEntityId,
        activeRelationshipId: state.activeRelationshipId,
        legalEntitiesCompanyId: state.legalEntitiesCompanyId,
      }),
      onRehydrateStorage: () => (state) => {
        if (state?.activeLegalEntityId) {
          setClientLegalEntityId(state.activeLegalEntityId);
          Cookies.set(
            AUTH_COOKIE_NAMES.activeLegalEntityId,
            state.activeLegalEntityId,
            { ...AUTH_COOKIE_OPTIONS, path: "/" }
          );
        }
      },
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
  v2Site: (siteId: string, legalEntityId?: string) =>
    ["vendor-network", "v2", "sites", siteId, legalEntityId] as const,
  v2LegalEntities: (companyId: string, params: Record<string, any> = {}) =>
    ["vendor-network", "v2", "companies", companyId, "legal-entities", params] as const,
  v2Documents: (companyId: string, params: Record<string, any> = {}) =>
    ["vendor-network", "v2", "companies", companyId, "documents", params] as const,
  v2EntityInvitations: (params: Record<string, any> = {}, legalEntityId?: string) =>
    ["vendor-network", "v2", "entity-invitations", params, legalEntityId] as const,
  v2EntityInvitationDetail: (relationshipId: string) =>
    ["vendor-network", "v2", "entity-invitations", "detail", relationshipId] as const,
  priceChanges: (companyId: string, purchaseOrderId: string) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId] as const,
  priceChangeEligibility: (companyId: string, purchaseOrderId: string) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId, "eligibility"] as const,
  priceChangeList: (companyId: string, purchaseOrderId: string, page = 1) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId, "list", page] as const,
  priceChangeDetail: (companyId: string, purchaseOrderId: string, requestId: string) =>
    ["vendor-portal", "price-changes", companyId, purchaseOrderId, "detail", requestId] as const,
};
