/**
 * VENDOR NETWORK TYPES (V2)
 */

export type CanonicalLifecycleStatus =
  | "invited"
  | "pending_vendor_action"
  | "pending_company_approval"
  | "active"
  | "rejected"
  | "suspended"
  | "inactive"
  | string;

export interface V2CompanyRelationship {
  vendorId: string;
  companyId: string;
  companyName: string;
  status: "Active" | "Inactive" | "archive" | "rejected" | "pending_approval" | string;
  lifecycleStatus?: CanonicalLifecycleStatus | null;
  legalEntityCount?: number;
  nextAction?: "accept_invitation" | "complete_onboarding" | "submitted" | "available" | "rejected" | string | null;
  availableActions?: string[];
  verificationRequested: boolean;
  verificationAvailable?: boolean;
  onboardingStatus?: string;
  currentStep?: string;
  approvalStatus?: string | null;
  decisionNote?: string | null;
  rejectionReason?: string | null;
  isPaymentEnabled?: boolean;
  usesCompanyBankingDetails?: boolean;
  onboardingMethod?: string;
  verification?: unknown | null;
  /** Current payment term for this company, embedded in GET /vendor-network/me/companies/:id */
  paymentTerms?: {
    paymentTermId: string;
    name: string;
    code?: string;
    days: number;
    status: PaymentTermStatus;
    revision?: number;
    rejectionReason?: string | null;
    reviewedAt?: string | null;
  } | null;
  businessDetails?: {
    legalName?: string | null;
    displayName?: string | null;
    email?: string | null;
    country?: string | null;
    businessAddress?: string | null;
    registrationNumber?: string | null;
    tin?: string | null;
    verificationMethod?: string | null;
  };
  bankingDetails?: {
    source?: string | null;
    bankName?: string | null;
    bankCode?: string | null;
    accountName?: string | null;
    maskedAccountNumber?: string | null;
    isComplete?: boolean;
  };
  documents?: {
    vendorDocumentId: string;
    documentType: string;
    originalName: string;
    mimeType?: string;
    fileSize?: number;
    fileUrl?: string;
    uploadedAt?: string;
    verificationStatus?: string;
    scope?: string;
    viewEndpoint?: string;
  }[];
}

export interface V2BusinessIdentity {
  businessName?: string;
  email?: string;
  registrationNumber?: string;
  country?: string;
  businessAddress?: string;
  verificationMethod?: "cac" | "tin" | string;
}

export interface V2OnboardingStatus {
  canSubmit: boolean;
  missingItems: string[];
  documentsRequired: boolean;
  verificationRequested: boolean;
  verificationAvailable: boolean;
  supportedVerificationMethods: string[];
  verificationMessage?: string;
  nextAction?: string;
  accessState?: string;
  businessIdentity: V2BusinessIdentity;
}

export interface BankAccountOption {
  bankOptionId: string;
  bankName: string;
  bankCode: string;
  accountName: string;
  maskedAccountNumber: string;
}

export interface V2VerificationPayload {
  method: "cac" | "tin" | string;
  identifier: string;
  expectedLegalName: string;
  companyId: string;
}

export interface AcceptCompanyPayload {
  bankOptionId?: string;
  bankName?: string;
  accountNumber?: string;
  bankCode?: string;
  accountName?: string;
}

export interface V2BusinessIdentityPayload {
  businessName?: string;
  email?: string;
  registrationNumber?: string;
  country?: string;
  businessAddress?: string;
  verificationMethod?: "cac" | "tin" | string;
}

export interface CompanyPaymentTermOption {
  vendorPaymentTermOptionId: string;
  code: string;
  name: string;
  description?: string;
  days: number;
  isActive: boolean;
  isSystem: boolean;
  requiresDays?: boolean;
  requiresDetails?: boolean;
  allowsInvoiceDueDate?: boolean;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface SaveCompanyPaymentTermPayload {
  /** Selecting a company preset — send ONLY this field */
  optionId?: string;
  /** Reusing a prior term — send ONLY this field */
  reusePaymentTermId?: string;
  /** Custom terms — send ONLY name + days (no optionId) */
  name?: string;
  days?: number;
  /** Required by some custom options (requiresDetails) */
  details?: string;
  /** Optional legal-entity relationship ID for entity-scoped payment terms */
  relationshipId?: string;
}

export type PaymentTermStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "superseded"
  | string;

export interface VendorPaymentTermSubmission {
  paymentTermId: string;
  companyId: string;
  companyName: string;
  vendorId: string;
  vendorName: string;
  code?: string;
  name: string;
  days: number;
  details?: string | null;
  status: PaymentTermStatus;
  revision: number;
  isCurrent: boolean;
  rejectionReason?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface VendorPaymentTermsListResponse {
  data: VendorPaymentTermSubmission[];
  meta: {
    totalCount: number;
    totalPages: number;
    currentPage: number;
    limit: number;
  };
}

// ─────────────────────────────────────────────
// VENDOR SITES
// ─────────────────────────────────────────────

export interface VendorSiteInput {
  id?: string;
  code: string;
  name: string;
  address: string;
  addressLine1?: string;
  addressLine2?: string;
  city: string;
  stateOrProvince: string;
  postalCode?: string;
  countryCode: string;
  isPrimary: boolean;
}

export interface VendorSiteAssignmentRef {
  assignmentId: string;
  vendorEntitySiteAssignmentId?: string;
  purpose: "purchasing" | "invoicing" | "remit_to" | string;
  status: "active" | "inactive" | string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
}

export interface VendorSiteLegalEntityRef {
  relationshipId?: string;
  vendorEntityRelationshipId?: string;
  legalEntityId: string;
  legalName: string;
  purposes?: string[];
  assignments?: VendorSiteAssignmentRef[];
  relationshipStatus?: string;
  lifecycleStatus?: CanonicalLifecycleStatus;
  purchasingEnabled?: boolean;
  invoicingEnabled?: boolean;
  paymentEnabled?: boolean;
}

export interface VendorSite extends VendorSiteInput {
  id: string;
  vendorSiteId?: string;
  vendorId?: string;
  vendorName?: string;
  companyId?: string;
  companyName?: string;
  isAttachedToEntity?: boolean;
  isAssignedToLegalEntity?: boolean;
  legalEntityCount?: number;
  relationshipId?: string | null;
  sitePurposes?: string[];
  purchasingEnabled?: boolean;
  invoicingEnabled?: boolean;
  paymentEnabled?: boolean;
  legalEntities?: VendorSiteLegalEntityRef[];
  status?: "active" | "inactive" | string;
  inactivationReason?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateVendorSitesPayload {
  sites: VendorSiteInput[];
}

export interface UpdateVendorSitePayload {
  code?: string;
  name?: string;
  address?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  stateOrProvince?: string;
  postalCode?: string;
  countryCode?: string;
  isPrimary?: boolean;
  status?: "active" | "inactive" | string;
  inactivationReason?: string;
}

// ─────────────────────────────────────────────
// VENDOR LEGAL ENTITIES (V2)
// ─────────────────────────────────────────────

export interface PaginationMeta {
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
}

export interface VendorLegalEntity {
  relationshipId: string;
  vendorEntityRelationshipId?: string;
  relationshipStatus: string;
  lifecycleStatus: CanonicalLifecycleStatus;
  onboardingStatus?: string;
  purchasingEnabled: boolean;
  invoicingEnabled: boolean;
  paymentEnabled: boolean;
  legalEntityId: string;
  code?: string;
  legalName: string;
  displayName?: string;
  isDefault?: boolean;
}

export interface VendorLegalEntitiesListResponse {
  data: VendorLegalEntity[];
  meta: PaginationMeta;
}

// ─────────────────────────────────────────────
// VENDOR DOCUMENTS LIBRARY (V2)
// ─────────────────────────────────────────────

export interface VendorDocumentItem {
  documentId: string;
  scope: "onboarding" | "legal_entity" | string;
  requestKey?: string | null;
  label?: string | null;
  documentType?: string | null;
  originalName: string;
  mimeType?: string;
  fileSize?: number;
  fileUrl?: string;
  viewEndpoint?: string;
  uploadedAt?: string;
  relationshipId?: string | null;
  companyId?: string;
  vendorId?: string;
  legalEntityCount?: number;
  legalEntities?: Array<{
    legalEntityId: string;
    legalName: string;
    relationshipId?: string;
  }>;
}

export interface VendorDocumentsListResponse {
  data: VendorDocumentItem[];
  meta: PaginationMeta;
}

// ─────────────────────────────────────────────
// VENDOR LEGAL-ENTITY INVITATIONS (V2)
// ─────────────────────────────────────────────

export interface EntityInvitationDocumentRequest {
  key: string;
  label: string;
  required: boolean;
  description?: string | null;
}

export interface EntityInvitationDocumentSubmission {
  documentId?: string;
  vendorDocumentId?: string;
  requestKey: string;
  documentType?: string;
  originalName?: string;
  fileUrl?: string;
  uploadedAt?: string;
  status?: string;
}

export interface EntityInvitationSiteAssignment {
  vendorEntitySiteAssignmentId?: string;
  vendorSiteId: string;
  siteName?: string;
  siteCode?: string;
  site?: {
    vendorSiteId?: string;
    code?: string;
    name?: string;
    status?: string;
    isPrimary?: boolean;
  } | null;
  purpose?: string;
  purposes?: string[];
  status?: string;
}

export interface LegalEntityInvitation {
  vendorEntityRelationshipId: string;
  relationshipId?: string;
  vendorId: string;
  companyId?: string;
  companyName?: string;
  legalEntity: {
    legalEntityId: string;
    legalName: string;
    displayName?: string | null;
    code?: string;
  };
  status: string;
  lifecycleStatus: CanonicalLifecycleStatus;
  onboardingStatus?: string;
  invitationStatus?: string;
  message?: string | null;
  invitationMessage?: string | null;
  decisionReason?: string | null;
  rejectionReason?: string | null;
  decisionNote?: string | null;
  paymentTermsCode?: string | null;
  paymentTermsName?: string | null;
  paymentTermsDays?: number | null;
  paymentTermsStatus?: string | null;
  requiresSeparatePaymentTerms?: boolean;
  requiresSeparateBankDetails?: boolean;
  hasSubmittedSeparatePaymentTerms?: boolean;
  hasSubmittedSeparateBankDetails?: boolean;
  documentRequests?: EntityInvitationDocumentRequest[];
  documentSubmissions?: EntityInvitationDocumentSubmission[];
  siteAssignments?: EntityInvitationSiteAssignment[];
  invitedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LegalEntityInvitationsListResponse {
  data: LegalEntityInvitation[];
  meta: PaginationMeta;
}


