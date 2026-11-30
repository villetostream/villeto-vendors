"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/stores/companyStore";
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
} from "@/lib/api/vendor-network";
import {
  AcceptCompanyPayload,
  V2BusinessIdentityPayload,
  V2VerificationPayload,
  SaveCompanyPaymentTermPayload,
  CreateVendorSitesPayload,
  UpdateVendorSitePayload,
  VendorSite,
} from "@/lib/types";

// Companies List
export function useMyCompanies(filters: Record<string, string | number> = {}) {
  return useQuery({
    queryKey: queryKeys.v2Companies(filters),
    queryFn: () => getMyCompanies(filters),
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
    refetchIntervalInBackground: options?.refetchIntervalInBackground,
    refetchOnWindowFocus: options?.refetchOnWindowFocus ?? true,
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
export function useSavedBankAccounts() {
  return useQuery({
    queryKey: queryKeys.v2BankAccounts(),
    queryFn: getSavedBankAccounts,
  });
}

// Accept Invitation
export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ companyId, payload }: { companyId: string; payload?: AcceptCompanyPayload }) =>
      acceptCompanyInvitation(companyId, payload),
    onSuccess: (_, { companyId }) => {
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
    mutationFn: ({ companyId, payload }: { companyId: string; payload: any }) =>
      saveV2BankingDetails(companyId, payload),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2BankAccounts() });
    },
  });
}

// ─────────────────────────────────────────────
// PAYMENT TERMS
// ─────────────────────────────────────────────

export function useCompanyPaymentTermOptions(companyId: string, legalEntity?: string) {
  return useQuery({
    queryKey: queryKeys.v2PaymentTermOptions(companyId, legalEntity),
    queryFn: () => getCompanyPaymentTermOptions(companyId, legalEntity),
    enabled: !!companyId,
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
    refetchIntervalInBackground: options?.refetchIntervalInBackground,
    refetchOnWindowFocus: options?.refetchOnWindowFocus ?? true,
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
    }: {
      companyId: string;
      payload: SaveCompanyPaymentTermPayload;
    }) => saveCompanyPaymentTerm(companyId, payload),
    onSuccess: (_, { companyId }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.v2PaymentTerms() });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Company(companyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.v2Onboarding(companyId) });
    },
  });
}

// ─────────────────────────────────────────────
// VENDOR SITES HOOKS
// ─────────────────────────────────────────────

export function useVendorSites(params?: {
  companyId?: string;
  legalEntityId?: string;
  status?: string;
  isPrimary?: boolean;
  assignment?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: queryKeys.v2Sites(params || {}),
    queryFn: () => getVendorSites(params),
  });
}

export function useVendorSite(siteId: string) {
  return useQuery({
    queryKey: queryKeys.v2Site(siteId),
    queryFn: () => getVendorSite(siteId),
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



