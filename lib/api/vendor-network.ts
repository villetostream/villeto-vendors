/**
 * VENDOR NETWORK API (V2)
 * Endpoints for the V2 multi-company onboarding flow.
 */

import { apiClient, uploadClient } from "./client";
import {
  V2CompanyRelationship,
  V2OnboardingStatus,
  V2BusinessIdentityPayload,
  BankAccountOption,
  AcceptCompanyPayload,
  V2VerificationPayload,
  CompanyPaymentTermOption,
  SaveCompanyPaymentTermPayload,
  VendorPaymentTermSubmission,
  VendorPaymentTermsListResponse,
  VendorSite,
  VendorSiteInput,
  CreateVendorSitesPayload,
  UpdateVendorSitePayload,
  VendorLegalEntity,
  VendorLegalEntitiesListResponse,
  VendorDocumentItem,
  VendorDocumentsListResponse,
  LegalEntityInvitation,
  LegalEntityInvitationsListResponse,
  PaginationMeta,
} from "@/lib/types";

function unwrapPaginated<T>(raw: any): { data: T[]; meta: PaginationMeta } {
  const inner = raw?.data ?? raw;
  const list: T[] = Array.isArray(inner?.data)
    ? inner.data
    : Array.isArray(inner?.items)
    ? inner.items
    : Array.isArray(inner)
    ? inner
    : [];
  const meta: PaginationMeta = inner?.meta ?? raw?.meta ?? {
    totalCount: list.length,
    totalPages: 1,
    currentPage: 1,
    limit: list.length || 20,
  };
  return { data: list, meta };
}

// ─────────────────────────────────────────────
// COMPANY RELATIONSHIPS
// ─────────────────────────────────────────────

export async function getMyCompanies(params?: {
  page?: number;
  limit?: number;
  status?: string;
  name?: string;
  companyName?: string;
}): Promise<{ data: V2CompanyRelationship[]; total: number }> {
  try {
    const { data } = await apiClient.get("/vendor-network/me/companies", { params });
    const rawList = Array.isArray(data?.data?.data)
      ? data.data.data
      : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.data?.companies)
      ? data.data.companies
      : Array.isArray(data?.data?.items)
      ? data.data.items
      : [];
    return {
      data: rawList,
      total: data?.data?.total ?? rawList.length,
    };
  } catch (err: any) {
    if (err?.response?.status === 404 || err?.status === 404) {
      try {
        const { data } = await apiClient.get("/vendors/me/companies");
        const rawList = Array.isArray(data?.data?.data)
          ? data.data.data
          : Array.isArray(data?.data)
          ? data.data
          : [];
        return {
          data: rawList,
          total: rawList.length,
        };
      } catch {
        throw err;
      }
    }
    throw err;
  }
}

export async function getMyCompany(companyId: string): Promise<V2CompanyRelationship | null> {
  try {
    const { data } = await apiClient.get(`/vendor-network/me/companies/${encodeURIComponent(companyId)}`);
    return data?.data ?? null;
  } catch (err: any) {
    // A brand-new vendor who hasn't completed business-identity yet may get a
    // 404 from this endpoint. Return null instead of throwing so the onboarding
    // router can fall back to the first step gracefully.
    if (err?.response?.status === 404 || err?.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function acceptCompanyInvitation(
  companyId: string,
  payload?: AcceptCompanyPayload
): Promise<{ success: boolean }> {
  const { data } = await apiClient.post(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/accept`,
    payload || {}
  );
  return data;
}

export async function rejectCompanyInvitation(companyId: string): Promise<{ success: boolean }> {
  const { data } = await apiClient.post(`/vendor-network/me/companies/${encodeURIComponent(companyId)}/reject`);
  return data;
}

// ─────────────────────────────────────────────
// ONBOARDING
// ─────────────────────────────────────────────

export async function getOnboardingStatus(companyId: string): Promise<V2OnboardingStatus> {
  const { data } = await apiClient.get(`/vendor-network/me/companies/${encodeURIComponent(companyId)}/onboarding`);
  return data?.data;
}

export async function saveV2BusinessIdentity(
  companyId: string,
  payload: V2BusinessIdentityPayload
): Promise<{ success: boolean }> {
  const { data } = await apiClient.patch(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/business-identity`,
    payload
  );
  return data;
}

export async function submitV2Onboarding(companyId: string): Promise<{ success: boolean }> {
  const { data } = await apiClient.post(`/vendor-network/me/companies/${encodeURIComponent(companyId)}/onboarding/submit`, {
    confirm: true,
  });
  return data;
}

// ─────────────────────────────────────────────
// VERIFICATION
// ─────────────────────────────────────────────

export async function verifyVendor(payload: V2VerificationPayload): Promise<{ success: boolean }> {
  const { data } = await apiClient.post("/vendor-network/me/verifications", payload);
  return data;
}

// ─────────────────────────────────────────────
// BANKING
// ─────────────────────────────────────────────

export async function getSavedBankAccounts(): Promise<BankAccountOption[]> {
  const { data } = await apiClient.get("/vendor-network/me/bank-accounts");
  return data?.data || [];
}

export async function saveV2BankingDetails(
  companyId: string,
  payload: {
    bankName: string;
    bankCode: string;
    accountName: string;
    accountNumber: string;
    bankOptionId?: string;
    relationshipId?: string;
  },
  legalEntityId?: string
): Promise<{ success: boolean }> {
  const headers: Record<string, string> = {};
  if (legalEntityId) {
    headers["X-Villeto-Legal-Entity"] = legalEntityId;
  }
  const { data } = await apiClient.patch(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/banking-details`,
    payload,
    { headers }
  );
  return data;
}


// ─────────────────────────────────────────────
// DOCUMENTS
// ─────────────────────────────────────────────

export interface UploadV2DocumentOptions {
  /** ISO date string (yyyy-MM-dd) — maps to backend field `issuedAt` */
  issuedAt?: string;
  /** ISO date string (yyyy-MM-dd) — maps to backend field `expiresAt` */
  expiresAt?: string;
  notApplicable?: boolean;
  /** Optional legal-entity relationship ID when uploading for an entity invitation */
  relationshipId?: string;
  /** Requested document key from an entity invitation (e.g. `tax_clearance_certificate`) */
  requestKey?: string;
  /** Explicit X-Villeto-Legal-Entity header override */
  legalEntityId?: string;
}

export async function uploadV2Document(
  companyId: string,
  type: string,
  file: File,
  onProgress?: (pct: number) => void,
  options?: UploadV2DocumentOptions
): Promise<{ document_id: string; url: string; file_name: string }> {
  const formData = new FormData();
  formData.append("documentType", type);
  formData.append("file", file);

  if (options?.issuedAt) {
    formData.append("issuedAt", options.issuedAt);
  }
  if (options?.expiresAt && !options.notApplicable) {
    formData.append("expiresAt", options.expiresAt);
  }
  if (options?.relationshipId) {
    formData.append("relationshipId", options.relationshipId);
  }
  if (options?.requestKey) {
    formData.append("requestKey", options.requestKey);
  }

  const headers: Record<string, string> = {};
  if (options?.legalEntityId) {
    headers["X-Villeto-Legal-Entity"] = options.legalEntityId;
  }

  const { data } = await uploadClient.patch(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/documents`,
    formData,
    {
      headers,
      onUploadProgress: (e) => {
        if (e.total && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      },
    }
  );
  return data?.data;
}

export async function viewV2Document(companyId: string, vendorDocumentId: string): Promise<{ url: string }> {
  const { data } = await apiClient.get(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/documents/${encodeURIComponent(vendorDocumentId)}/view`
  );
  return data?.data;
}

// ─────────────────────────────────────────────
// PAYMENT TERMS
// ─────────────────────────────────────────────

export async function getCompanyPaymentTermOptions(
  companyId: string,
  legalEntity?: string
): Promise<CompanyPaymentTermOption[]> {
  const headers: Record<string, string> = {};
  if (legalEntity) {
    headers["X-Villeto-Legal-Entity"] = legalEntity;
  }
  const { data } = await apiClient.get(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/payment-term-options`,
    { headers }
  );
  return Array.isArray(data?.data) ? data.data : [];
}

export async function saveCompanyPaymentTerm(
  companyId: string,
  payload: SaveCompanyPaymentTermPayload,
  legalEntityId?: string
): Promise<{ success: boolean; data?: VendorPaymentTermSubmission }> {
  const headers: Record<string, string> = {};
  if (legalEntityId) {
    headers["X-Villeto-Legal-Entity"] = legalEntityId;
  }
  const { data } = await apiClient.put(
    `/vendor-network/me/companies/${encodeURIComponent(companyId)}/payment-terms`,
    payload,
    { headers }
  );
  return data;
}

export async function getVendorPaymentTerms(
  params?: {
    page?: number;
    limit?: number;
    status?: string;
    companyId?: string;
    companyName?: string;
  },
  legalEntity?: string
): Promise<VendorPaymentTermsListResponse> {
  const headers: Record<string, string> = {};
  if (legalEntity) {
    headers["X-Villeto-Legal-Entity"] = legalEntity;
  }

  const cleanParams: Record<string, any> = {};
  if (params?.page) cleanParams.page = params.page;
  if (params?.limit) cleanParams.limit = params.limit;
  if (params?.status) cleanParams.status = params.status;
  if (params?.companyId) cleanParams.companyId = params.companyId;
  if (params?.companyName) cleanParams.companyName = params.companyName;

  const { data } = await apiClient.get("/vendor-network/me/payment-terms", {
    params: Object.keys(cleanParams).length > 0 ? cleanParams : undefined,
    headers,
  });

  const rawList = Array.isArray(data?.data?.data)
    ? data.data.data
    : Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.data?.items)
    ? data.data.items
    : Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data)
    ? data
    : [];

  const rawMeta = data?.meta || data?.data?.meta || {
    totalCount: rawList.length,
    totalPages: 1,
    currentPage: 1,
    limit: rawList.length || 10,
  };

  return {
    data: rawList,
    meta: rawMeta,
  };
}

export async function getVendorPaymentTermById(
  paymentTermId: string
): Promise<VendorPaymentTermSubmission> {
  const { data } = await apiClient.get(
    `/vendor-network/me/payment-terms/${encodeURIComponent(paymentTermId)}`
  );
  return data?.data ?? data;
}

// ─────────────────────────────────────────────
// VENDOR SITES
// ─────────────────────────────────────────────

function normalizeSite(site: any): VendorSite {
  const id = site?.id || site?.vendorSiteId || "";
  return {
    ...site,
    id,
    vendorSiteId: site?.vendorSiteId || id,
    address: site?.address || site?.addressLine1 || "",
    addressLine1: site?.addressLine1 || site?.address || "",
  };
}

export async function getVendorSites(params?: {
  companyId?: string;
  legalEntityId?: string;
  status?: string;
  isPrimary?: boolean;
  assignment?: string;
  page?: number;
  limit?: number;
}): Promise<VendorSite[]> {
  const { data } = await apiClient.get("/vendor-network/v2/me/sites", { params });
  const rawList = Array.isArray(data?.data?.data)
    ? data.data.data
    : Array.isArray(data?.data?.sites)
    ? data.data.sites
    : Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data)
    ? data
    : [];
  return rawList.map(normalizeSite);
}

export async function getVendorSite(
  siteId: string,
  legalEntityId?: string
): Promise<VendorSite | null> {
  const { data } = await apiClient.get(
    `/vendor-network/v2/me/sites/${encodeURIComponent(siteId)}`,
    { params: legalEntityId ? { legalEntityId } : undefined }
  );
  const raw = data?.data ?? null;
  return raw ? normalizeSite(raw) : null;
}

export async function createVendorSites(
  companyId: string,
  payload: CreateVendorSitesPayload
): Promise<VendorSite[]> {
  const { data } = await apiClient.post(
    `/vendor-network/v2/me/companies/${encodeURIComponent(companyId)}/sites`,
    payload
  );
  const rawList = Array.isArray(data?.data?.sites)
    ? data.data.sites
    : Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data)
    ? data
    : [];
  return rawList.map(normalizeSite);
}

export async function updateVendorSite(
  companyId: string,
  siteId: string,
  payload: UpdateVendorSitePayload
): Promise<VendorSite> {
  const { data } = await apiClient.patch(
    `/vendor-network/v2/me/companies/${encodeURIComponent(companyId)}/sites/${encodeURIComponent(siteId)}`,
    payload
  );
  return normalizeSite(data?.data ?? data);
}

// ─────────────────────────────────────────────
// VENDOR LEGAL ENTITIES (V2)
// ─────────────────────────────────────────────

export async function getMyCompanyLegalEntities(
  companyId: string,
  params?: {
    page?: number;
    limit?: number;
    legalName?: string;
  }
): Promise<VendorLegalEntitiesListResponse> {
  const { data } = await apiClient.get(
    `/vendor-network/v2/me/companies/${encodeURIComponent(companyId)}/legal-entities`,
    { params }
  );
  const unwrapped = unwrapPaginated<VendorLegalEntity>(data);
  return {
    data: unwrapped.data.map((item: any) => ({
      ...item,
      relationshipId: item.relationshipId || item.vendorEntityRelationshipId || "",
    })),
    meta: unwrapped.meta,
  };
}

// ─────────────────────────────────────────────
// VENDOR DOCUMENT LIBRARY (V2)
// ─────────────────────────────────────────────

export async function getMyCompanyDocuments(
  companyId: string,
  params?: {
    page?: number;
    limit?: number;
    legalEntityId?: string;
  }
): Promise<VendorDocumentsListResponse> {
  const { data } = await apiClient.get(
    `/vendor-network/v2/me/companies/${encodeURIComponent(companyId)}/documents`,
    { params }
  );
  return unwrapPaginated<VendorDocumentItem>(data);
}

// ─────────────────────────────────────────────
// VENDOR LEGAL-ENTITY INVITATIONS (V2)
// ─────────────────────────────────────────────

export async function getLegalEntityInvitations(
  params?: {
    page?: number;
    limit?: number;
  },
  legalEntityId?: string
): Promise<LegalEntityInvitationsListResponse> {
  const headers: Record<string, string> = {};
  if (legalEntityId) {
    headers["X-Villeto-Legal-Entity"] = legalEntityId;
  }
  const { data } = await apiClient.get("/vendor-network/v2/me/entity-invitations", {
    params,
    headers,
  });
  const unwrapped = unwrapPaginated<LegalEntityInvitation>(data);
  return {
    data: unwrapped.data.map((item: any) => ({
      ...item,
      vendorEntityRelationshipId:
        item.vendorEntityRelationshipId || item.relationshipId || "",
      relationshipId:
        item.relationshipId || item.vendorEntityRelationshipId || "",
    })),
    meta: unwrapped.meta,
  };
}

export async function getLegalEntityInvitationDetail(
  relationshipId: string
): Promise<LegalEntityInvitation | null> {
  const { data } = await apiClient.get(
    `/vendor-network/v2/me/entity-invitations/${encodeURIComponent(relationshipId)}`
  );
  const item = data?.data ?? data ?? null;
  if (!item) return null;
  return {
    ...item,
    vendorEntityRelationshipId:
      item.vendorEntityRelationshipId || item.relationshipId || relationshipId,
    relationshipId:
      item.relationshipId || item.vendorEntityRelationshipId || relationshipId,
  };
}

export async function acceptLegalEntityInvitation(
  relationshipId: string,
  payload: { confirm: boolean } = { confirm: true },
  legalEntityId?: string
): Promise<any> {
  const headers: Record<string, string> = {};
  if (legalEntityId) {
    headers["X-Villeto-Legal-Entity"] = legalEntityId;
  }
  const { data } = await apiClient.post(
    `/vendor-network/v2/me/entity-invitations/${encodeURIComponent(relationshipId)}/accept`,
    payload,
    { headers }
  );
  return data?.data ?? data;
}

export async function declineLegalEntityInvitation(
  relationshipId: string,
  payload: { reason: string },
  legalEntityId?: string
): Promise<any> {
  const headers: Record<string, string> = {};
  if (legalEntityId) {
    headers["X-Villeto-Legal-Entity"] = legalEntityId;
  }
  const { data } = await apiClient.post(
    `/vendor-network/v2/me/entity-invitations/${encodeURIComponent(relationshipId)}/decline`,
    payload,
    { headers }
  );
  return data?.data ?? data;
}


