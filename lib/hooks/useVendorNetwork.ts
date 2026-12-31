"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/stores/companyStore";
import { getVendorCompanies } from "@/lib/api/vendor";
import {
  getMyCompanies,
  getMyCompany,
  getOnboardingStatus,
  acceptCompanyInvitation,
  rejectCompanyInvitation,
  saveV2BusinessIdentity,
  submitV2Onboarding,
  verifyVendor,
  getSavedBankAccounts,
  saveV2BankingDetails,
  getCompanyPaymentTermOptions,
  saveCompanyPaymentTerm,
  getVendorPaymentTerms,
  getVendorPaymentTermById,
  getVendorSites,
  getVendorSite,
  createVendorSites,
  updateVendorSite,
  getMyCompanyLegalEntities,
  getMyCompanyDocuments,
  getLegalEntityInvitations,
  getLegalEntityInvitationDetail,
  acceptLegalEntityInvitation,
  declineLegalEntityInvitation,
} from "@/lib/api/vendor-network";
import {
  AcceptCompanyPayload,
  V2BusinessIdentityPayload,
  V2CompanyRelationship,
  V2VerificationPayload,
  SaveCompanyPaymentTermPayload,
  CreateVendorSitesPayload,
  UpdateVendorSitePayload,
  VendorSite,
} from "@/lib/types";

// Companies List
// When called with empty filters, shares the canonical `queryKeys.companies()` cache
// with AuthInitializer, CompanySwitcher, and ProfilePage to prevent duplicate
// GET /vendor-network/me/companies requests on initial load.
export function useMyCompanies(filters: Record<string, string | number> = {}) {
  const hasFilters = Object.keys(filters).length > 0;

  return useQuery({
    queryKey: hasFilters ? queryKeys.v2Companies(filters) : queryKeys.companies(),
    queryFn: async () => {
      if (hasFilters) {
        return getMyCompanies(filters);
      }
      return getVendorCompanies();
    },
    select: (raw: any): { data: V2CompanyRelationship[]; total: number } => {
      if (Array.isArray(raw)) {
        return {
          data: raw as unknown as V2CompanyRelationship[],
          total: raw.length,
        };
      }
      return raw;
    },
  });
}

// Single Company
export function useMyCompany(
  companyId: string,
  options?: {
    refetchInterval?: number | false | ((query: any) => number | false);
    refetchIntervalInBackground?: boolean;
    refetchOnWindowFocus?: boolean;
  }
) {
  return useQuery({
    queryKey: queryKeys.v2Company(companyId),
    queryFn: () => getMyCompany(companyId),
    enabled: !!companyId,
    refetchInterval: options?.refetchInterval,
    refetchIntervalInBackground: options?.refetchIntervalInBackground ?? false,
    refetchOnWindowFocus: options?.refetchOnWindowFocus ?? false,
    // getMyCompany returns null on 404 (brand-new vendor not yet registered
    // on the vendor-network side). No point retrying a deliberate 404.
    retry: (failureCount, error: any) => {
      if (error?.response?.status === 404 || error?.status === 404) return false;
      return failureCount < 2;
    },
  });
}

// Onboarding Status
export function useOnboardingStatus(companyId: string) {
  return useQuery({
    queryKey: queryKeys.v2Onboarding(companyId),
    queryFn: () => getOnboardingStatus(companyId),
    enabled: !!companyId,
  });
}

// Bank Accounts
export function useSavedBankAccounts(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.v2BankAccounts(),
    queryFn: getSavedBankAccounts,
    enabled: options?.enabled ?? true,
  });
}

// Accept Invitation
export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companyId, payload }: { companyId: string; payload?: AcceptCompanyPayload }) =>
      acceptCompanyInvitation(companyId, payload),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies() });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Companies() });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
    },
  });
}

// Reject Invitation
export function useRejectInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (companyId: string) => rejectCompanyInvitation(companyId),
    onSuccess: (_, companyId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies() });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Companies() });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
    },
  });
}

// Save Business Identity
export function useSaveV2BusinessIdentity() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companyId, payload }: { companyId: string; payload: V2BusinessIdentityPayload }) =>
      saveV2BusinessIdentity(companyId, payload),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
    },
  });
}

// Submit Onboarding
export function useSubmitV2Onboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (companyId: string) => submitV2Onboarding(companyId),
    onSuccess: (_, companyId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Companies() });
      queryClient.invalidateQueries({ queryKey: queryKeys.companies() });
      queryClient.invalidateQueries({ queryKey: queryKeys.profile() });
    },
  });
}

// Verify Vendor
export function useVerifyVendor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: V2VerificationPayload) => verifyVendor(payload),
    onSuccess: (_, payload) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(payload.companyId) });
    },
  });
}

// Save Banking
export function useSaveV2BankingDetails() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      companyId,
      payload,
      legalEntityId,
    }: {
      companyId: string;
      payload: any;
      legalEntityId?: string;
    }) => saveV2BankingDetails(companyId, payload, legalEntityId),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2BankAccounts() });
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "entity-invitations"] });
    },
  });
}

// ─────────────────────────────────────────────
// PAYMENT TERMS
// ─────────────────────────────────────────────

export function useCompanyPaymentTermOptions(
  companyId: string,
  legalEntity?: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.v2PaymentTermOptions(companyId, legalEntity),
    queryFn: () => getCompanyPaymentTermOptions(companyId, legalEntity),
    enabled: !!companyId && (options?.enabled ?? true),
  });
}

export function useVendorPaymentTerms(
  filters: Record<string, string | number> = {},
  legalEntity?: string,
  options?: {
    refetchInterval?: number | false | ((query: any) => number | false);
    refetchIntervalInBackground?: boolean;
    refetchOnWindowFocus?: boolean;
    enabled?: boolean;
  }
) {
  return useQuery({
    queryKey: queryKeys.v2PaymentTerms(filters, legalEntity),
    queryFn: () => getVendorPaymentTerms(filters, legalEntity),
    enabled: options?.enabled ?? true,
    refetchInterval: options?.refetchInterval,
    refetchIntervalInBackground: options?.refetchIntervalInBackground ?? false,
    refetchOnWindowFocus: options?.refetchOnWindowFocus ?? false,
  });
}

export function useVendorPaymentTerm(paymentTermId: string) {
  return useQuery({
    queryKey: queryKeys.v2PaymentTerm(paymentTermId),
    queryFn: () => getVendorPaymentTermById(paymentTermId),
    enabled: !!paymentTermId,
  });
}

export function useSaveCompanyPaymentTerm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      companyId,
      payload,
      legalEntityId,
    }: {
      companyId: string;
      payload: SaveCompanyPaymentTermPayload;
      legalEntityId?: string;
    }) => saveCompanyPaymentTerm(companyId, payload, legalEntityId),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2PaymentTerms() });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "entity-invitations"] });
    },
  });
}

// ─────────────────────────────────────────────
// VENDOR SITES HOOKS
// ─────────────────────────────────────────────

export function useVendorSites(
  params?: {
    companyId?: string;
    legalEntityId?: string;
    status?: string;
    isPrimary?: boolean;
    assignment?: string;
    page?: number;
    limit?: number;
  },
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.v2Sites(params || {}),
    queryFn: () => getVendorSites(params),
    enabled: options?.enabled ?? true,
  });
}

export function useVendorSite(siteId: string, legalEntityId?: string) {
  return useQuery({
    queryKey: queryKeys.v2Site(siteId, legalEntityId),
    queryFn: () => getVendorSite(siteId, legalEntityId),
    enabled: !!siteId,
  });
}

export function useCreateVendorSites() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      companyId,
      payload,
    }: {
      companyId: string;
      payload: CreateVendorSitesPayload;
    }) => createVendorSites(companyId, payload),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "sites"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
    },
  });
}

export function useUpdateVendorSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      companyId,
      siteId,
      payload,
    }: {
      companyId: string;
      siteId: string;
      payload: UpdateVendorSitePayload;
    }) => updateVendorSite(companyId, siteId, payload),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "sites"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
    },
  });
}

// ─────────────────────────────────────────────
// VENDOR LEGAL ENTITIES HOOKS (V2)
// ─────────────────────────────────────────────

export function useMyCompanyLegalEntities(
  companyId: string,
  params?: {
    page?: number;
    limit?: number;
    legalName?: string;
  },
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.v2LegalEntities(companyId, params || {}),
    queryFn: () => getMyCompanyLegalEntities(companyId, params),
    enabled: Boolean(companyId) && (options?.enabled ?? true),
    staleTime: 1000 * 60 * 2,
  });
}

// ─────────────────────────────────────────────
// VENDOR DOCUMENT LIBRARY HOOKS (V2)
// ─────────────────────────────────────────────

export function useMyCompanyDocuments(
  companyId: string,
  params?: {
    page?: number;
    limit?: number;
    legalEntityId?: string;
  },
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.v2Documents(companyId, params || {}),
    queryFn: () => getMyCompanyDocuments(companyId, params),
    enabled: Boolean(companyId) && (options?.enabled ?? true),
  });
}

// ─────────────────────────────────────────────
// VENDOR LEGAL-ENTITY INVITATIONS HOOKS (V2)
// ─────────────────────────────────────────────

export function useLegalEntityInvitations(
  params?: { page?: number; limit?: number },
  legalEntityId?: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.v2EntityInvitations(params || {}, legalEntityId),
    queryFn: () => getLegalEntityInvitations(params, legalEntityId),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 2,
  });
}

export function useLegalEntityInvitationDetail(
  relationshipId: string,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.v2EntityInvitationDetail(relationshipId),
    queryFn: () => getLegalEntityInvitationDetail(relationshipId),
    enabled: Boolean(relationshipId) && (options?.enabled ?? true),
  });
}

export function useAcceptLegalEntityInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      relationshipId,
      confirm = true,
      legalEntityId,
    }: {
      relationshipId: string;
      confirm?: boolean;
      legalEntityId?: string;
    }) => acceptLegalEntityInvitation(relationshipId, { confirm }, legalEntityId),
    onSuccess: (_, { relationshipId }) => {
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "entity-invitations"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2EntityInvitationDetail(relationshipId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.companies() });
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "companies"] });
    },
  });
}

export function useDeclineLegalEntityInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      relationshipId,
      reason,
      legalEntityId,
    }: {
      relationshipId: string;
      reason: string;
      legalEntityId?: string;
    }) => declineLegalEntityInvitation(relationshipId, { reason }, legalEntityId),
    onSuccess: (_, { relationshipId }) => {
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "entity-invitations"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2EntityInvitationDetail(relationshipId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.companies() });
      queryClient.invalidateQueries({ queryKey: ["vendor-network", "v2", "companies"] });
    },
  });
}



