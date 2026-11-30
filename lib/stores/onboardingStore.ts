/**
 * ONBOARDING STORE
 * Manages state across all 4 onboarding steps.
 * Persisted to sessionStorage so progress survives page reload.
 */

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  BusinessIdentityForm,
  BankingDetailsForm,
  DocumentType,
  OnboardingMode,
  VendorSiteInput,
} from "@/lib/types";


export type OnboardingStep =
  | "business-identity"
  | "banking"
  | "payment-terms"
  | "sites"
  | "documents"
  | "review";

export interface PaymentTermsData {
  arrangement?: string;
  period?: string;
  customPeriod?: string;
  advancePercentage?: number;
  notes?: string;
  optionId?: string;
  name?: string;
  days?: number;
}

interface DocumentState {
  type: DocumentType;
  label: string;
  required: boolean;
  file_name?: string;
  document_id?: string;
  url?: string;
  uploaded: boolean;
  /** ISO-8601 issue date / date of incorporation — for applicable document types. */
  issuedAt?: string;
  /** ISO-8601 expiration date — only sent for applicable document types. */
  expiresAt?: string;
  /** For government IDs that do not expire */
  noExpiry?: boolean;
  /** Secondary screenshot/image upload result — only for applicable document types. */
  screenshot?: {
    file_name?: string;
    document_id?: string;
    url?: string;
  };
}

/** Shape of the validated invite coming from POST /vendors/invitations/preview */
export interface InviteContext {
  token: string;
  vendorId: string;
  vendorInvitationId: string;
  email: string;
  displayName: string;
  legalName: string;
}

interface OnboardingState {
  currentStep: OnboardingStep;
  onboardingMode: OnboardingMode | null;

  // Invite context (set after /invite page validates the token)
  inviteToken: string | null;
  vendorId: string | null;
  vendorInvitationId: string | null;
  vendorEmail: string | null;
  /** Display name from the invitation (e.g. "Acme Supplies") */
  businessName: string | null;
  /** Legal / registered name (e.g. "Acme Supplies Limited") */
  legalBusinessName: string | null;

  // Step data
  businessIdentity: Partial<BusinessIdentityForm>;
  banking: Partial<BankingDetailsForm & { bank_code: string }>;
  paymentTerms?: PaymentTermsData | null;
  sites: VendorSiteInput[];
  documents: DocumentState[];

  // Verification results
  bankResolvedName: string | null;
  bankMatchScore: number | null;
  bankFlagged: boolean;

  // Actions
  setInviteContext: (ctx: InviteContext) => void;
  setStep: (step: OnboardingStep) => void;
  saveBusinessIdentity: (data: BusinessIdentityForm) => void;
  saveBanking: (
    data: BankingDetailsForm & { bank_code: string },
    resolvedName: string,
    matchScore: number
  ) => void;
  savePaymentTerms: (data: PaymentTermsData) => void;
  saveSites: (sites: VendorSiteInput[]) => void;
  updateDocument: (type: DocumentType, update: Partial<DocumentState>) => void;
  /** Hydrate store after login — fills vendor identity + any partial step data from the session */
  hydrateFromSession: (session: {
    vendorId: string;
    email: string;
    legalName: string;
    displayName: string;
    businessIdentity?: {
      businessName?: string | null;
      email?: string | null;
      registrationNumber?: string | null;
      country?: string | null;
      businessAddress?: string | null;
    } | null;
    bankingDetails?: {
      bankName?: string;
      accountNumber?: string;
      accountName?: string;
      routingNumber?: string;
    } | null;
    documents?: {
      uploaded?: Array<{
        documentType: DocumentType;
        originalName: string;
        fileUrl: string;
        issuedAt?: string;
        issueDate?: string;
        expiresAt?: string;
        expiryDate?: string;
        noExpiry?: boolean;
        notApplicable?: boolean;
      }>;
    } | null;
    onboardingMode?: OnboardingMode | null;
  }) => void;
  reset: () => void;
}

const DEFAULT_DOCUMENTS: DocumentState[] = [
  {
    type: "certificate_of_incorporation",
    label: "Certificate of Incorporation",
    required: true,
    uploaded: false,
  },
  {
    type: "tax_certificate",
    label: "Tax Clearance Certificate (TCC)",
    required: true,
    uploaded: false,
  },
  {
    type: "government_id",
    label: "Government ID",
    required: true,
    uploaded: false,
  },
  {
    type: "bank_document",
    label: "Bank Doc (Optional)",
    required: false,
    uploaded: false,
  },
];

const STEPS: OnboardingStep[] = [
  "business-identity",
  "banking",
  "payment-terms",
  "sites",
  "documents",
  "review",
];

export function getStepIndex(step: OnboardingStep) {
  return STEPS.indexOf(step);
}

export function getNextStep(current: OnboardingStep): OnboardingStep | null {
  const idx = STEPS.indexOf(current);
  return idx < STEPS.length - 1 ? STEPS[idx + 1] : null;
}

export function getPrevStep(current: OnboardingStep): OnboardingStep | null {
  const idx = STEPS.indexOf(current);
  return idx > 0 ? STEPS[idx - 1] : null;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      currentStep: "business-identity",
      onboardingMode: null,
      inviteToken: null,
      vendorId: null,
      vendorInvitationId: null,
      vendorEmail: null,
      businessName: null,
      legalBusinessName: null,
      businessIdentity: {},
      banking: {},
      paymentTerms: null,
      sites: [],
      documents: DEFAULT_DOCUMENTS,
      bankResolvedName: null,
      bankMatchScore: null,
      bankFlagged: false,

      setInviteContext: (ctx) =>
        set({
          inviteToken: ctx.token,
          vendorId: ctx.vendorId,
          vendorInvitationId: ctx.vendorInvitationId,
          vendorEmail: ctx.email,
          businessName: ctx.displayName,
          legalBusinessName: ctx.legalName,
        }),

      setStep: (step) => set({ currentStep: step }),

      saveBusinessIdentity: (data) =>
        set({ businessIdentity: data, currentStep: "banking" }),

      saveBanking: (data, resolvedName, matchScore) =>
        set({
          banking: data,
          bankResolvedName: resolvedName,
          bankMatchScore: matchScore,
          bankFlagged: matchScore < 90,
          currentStep: "payment-terms",
        }),

      savePaymentTerms: (data) =>
        set({
          paymentTerms: data,
          currentStep: "sites",
        }),

      saveSites: (sites) =>
        set({
          sites,
          currentStep: "documents",
        }),

      updateDocument: (type, update) =>
        set((state) => ({
          documents: state.documents.map((d) =>
            d.type === type ? { ...d, ...update } : d
          ),
        })),

      hydrateFromSession: (session) =>
        set((state) => {
          const isNewVendor = state.vendorId && state.vendorId !== session.vendorId;
          const current = isNewVendor ? {} : state.businessIdentity;

          return {
            vendorId: session.vendorId,
            vendorEmail: session.email,
            businessName: session.displayName,
            legalBusinessName: session.legalName,
            // Prefer server data if present, fallback to local state (if same vendor), then defaults
            businessIdentity: {
              business_name:
                session.businessIdentity?.businessName ||
                current.business_name ||
                session.legalName ||
                session.displayName ||
                "",
              business_email:
                session.businessIdentity?.email ||
                current.business_email ||
                session.email ||
                "",
              registration_number:
                session.businessIdentity?.registrationNumber ||
                current.registration_number ||
                "",
              country:
                session.businessIdentity?.country ||
                current.country ||
                "",
              business_address:
                session.businessIdentity?.businessAddress ||
                current.business_address ||
                "",
            },
            onboardingMode: session.onboardingMode ?? null,
            ...(session.bankingDetails
              ? {
                  banking: {
                    bank_name: session.bankingDetails.bankName || "",
                    account_number: session.bankingDetails.accountNumber || "",
                    account_name: session.bankingDetails.accountName || "",
                    routing_number: session.bankingDetails.routingNumber || "",
                    // We don't have bank_code here necessarily, but the form handles fallback
                  }
                }
              : isNewVendor ? { banking: {} } : {}),
            ...(session.documents?.uploaded
              ? {
                  documents: state.documents.map((d) => {
                    const uploaded = session.documents!.uploaded!.find((u) => u.documentType === d.type);
                    if (uploaded) {
                      return {
                        ...d,
                        uploaded: true,
                        file_name: uploaded.originalName,
                        url: uploaded.fileUrl,
                        issuedAt: uploaded.issuedAt || uploaded.issueDate || d.issuedAt,
                        expiresAt: uploaded.expiresAt || uploaded.expiryDate || d.expiresAt,
                        noExpiry: uploaded.noExpiry ?? (uploaded.notApplicable !== undefined ? uploaded.notApplicable : d.noExpiry),
                      };
                    }
                    return d;
                  })
                }
              : isNewVendor ? { documents: DEFAULT_DOCUMENTS } : {}),
            ...(isNewVendor && !session.bankingDetails
              ? {
                  bankResolvedName: null,
                  bankMatchScore: null,
                  bankFlagged: false,
                }
              : {}),
          };
        }),

      reset: () =>
        set({
          currentStep: "business-identity",
          onboardingMode: null,
          inviteToken: null,
          vendorId: null,
          vendorInvitationId: null,
          vendorEmail: null,
          businessName: null,
          legalBusinessName: null,
          businessIdentity: {},
          banking: {},
          paymentTerms: null,
          documents: DEFAULT_DOCUMENTS,
          bankResolvedName: null,
          bankMatchScore: null,
          bankFlagged: false,
        }),
    }),
    {
      name: "villeto-onboarding",
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? sessionStorage : localStorage
      ),
      // Persist step progress, form data, and invite-context identity fields.
      // vendorEmail / businessName / legalBusinessName are included so the
      // business-identity page can lock and pre-fill invitation fields even after
      // a navigation or reload clears the in-memory store. They are NOT sensitive
      // (email was already in the URL params on the invite page).
      partialize: (state) => ({
        currentStep: state.currentStep,
        vendorEmail: state.vendorEmail,
        businessName: state.businessName,
        legalBusinessName: state.legalBusinessName,
        businessIdentity: state.businessIdentity,
        banking: state.banking,
        paymentTerms: state.paymentTerms,
        documents: state.documents,
        bankResolvedName: state.bankResolvedName,
        bankMatchScore: state.bankMatchScore,
        bankFlagged: state.bankFlagged,
        onboardingMode: state.onboardingMode,
      }),
      // Bump version whenever persisted shape changes to trigger migrate()
      version: 2,
      migrate: (persisted: unknown, fromVersion: number) => {
        const state = persisted as Record<string, unknown>;
        // v1 → v2: rename bank_doc → bank_document
        if (fromVersion < 2 && Array.isArray(state.documents)) {
          state.documents = (state.documents as Array<Record<string, unknown>>).map((doc) =>
            doc.type === "bank_doc" ? { ...doc, type: "bank_document" } : doc
          );
        }
        return state;
      },
    }
  )
);
