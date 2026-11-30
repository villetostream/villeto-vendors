"use client";

import { use, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  useCompanyOnboardingStore,
  fingerprint,
} from "@/lib/stores/companyOnboardingStore";
import { BusinessSitesForm } from "@/components/onboarding/BusinessSitesForm";
import {
  useVendorSites,
  useCreateVendorSites,
  useMyCompany,
} from "@/lib/hooks/useVendorNetwork";
import { useAuthStore } from "@/lib/stores/authStore";
import Cookies from "js-cookie";
import { AUTH_COOKIE_NAMES } from "@/lib/constants/auth";
import { VendorSiteInput } from "@/lib/types";
import { toast } from "sonner";

export default function V2SitesPage({
  params,
}: {
  params: Promise<{ companyId: string }>;
}) {
  const resolvedParams = use(params);
  const companyId = resolvedParams.companyId;
  const router = useRouter();
  const store = useCompanyOnboardingStore();

  const { data: company } = useMyCompany(companyId);
  const { data: existingSites = [], isLoading: isLoadingSites } =
    useVendorSites({ companyId });
  const createSitesMutation = useCreateVendorSites();

  const authUser = useAuthStore((s) => s.user);
  const cookieApproval =
    typeof window !== "undefined"
      ? Cookies.get(AUTH_COOKIE_NAMES.approvalStatus)
      : undefined;

  const isApproved =
    company?.approvalStatus === "approved" ||
    authUser?.approvalStatus === "approved" ||
    cookieApproval === "approved" ||
    (company?.status ?? "").toLowerCase() === "active";

  // Initial sites resolution: only real sites from store or backend, no auto-generated dummy sites
  const initialSites = useMemo<VendorSiteInput[]>(() => {
    // 1. If stored locally in state, prioritize it
    if (store.sites && store.sites.length > 0) {
      return store.sites;
    }

    // 2. If fetched from backend, populate
    if (existingSites && existingSites.length > 0) {
      return existingSites.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        address: s.address || s.addressLine1 || "",
        addressLine1: s.addressLine1 || s.address || "",
        addressLine2: s.addressLine2 || "",
        city: s.city,
        stateOrProvince: s.stateOrProvince,
        postalCode: s.postalCode,
        countryCode: s.countryCode,
        isPrimary: Boolean(s.isPrimary),
      }));
    }

    // No dummy fallback: vendor must explicitly add at least one site
    return [];
  }, [store.sites, existingSites]);

  const handleContinue = async (sitesToSave: VendorSiteInput[]) => {
    try {
      const payloadSites = sitesToSave.map((site) => ({
        code: site.code.trim(),
        name: site.name.trim(),
        address: site.address.trim(),
        addressLine1: site.address.trim(),
        addressLine2: site.addressLine2 || "",
        city: site.city.trim(),
        stateOrProvince: site.stateOrProvince.trim(),
        postalCode: site.postalCode?.trim() || undefined,
        countryCode: site.countryCode.trim().toUpperCase(),
        isPrimary: Boolean(site.isPrimary),
      }));

      const fp = fingerprint({ sites: payloadSites });
      const lastFp = store.savedFingerprints["sites"];

      // If unchanged and already saved, skip network call
      if (lastFp !== fp) {
        await createSitesMutation.mutateAsync({
          companyId,
          payload: { sites: payloadSites },
        });
        store.markStepSaved("sites", fp);
      }

      store.saveSitesLocally(sitesToSave);

      // Navigate to documents if required, otherwise review
      if (store.onboardingStatus?.documentsRequired) {
        router.push(`/onboarding/${companyId}/documents`);
      } else {
        router.push(`/onboarding/${companyId}/review`);
      }
    } catch (err: any) {
      const msg = err?.message || "";
      if (
        msg.includes("VENDOR_SITE_BATCH_DUPLICATE") ||
        msg.includes("duplicate")
      ) {
        toast.error(
          "Duplicate site codes or addresses found. Each site must be unique."
        );
      } else if (
        msg.includes("VENDOR_SITE_ALREADY_EXISTS") ||
        msg.includes("already registered")
      ) {
        toast.error("A site with this code or address already exists.");
      } else {
        toast.error(msg || "Failed to save business sites. Please try again.");
      }
    }
  };

  return (
    <BusinessSitesForm
      initialSites={initialSites}
      onContinue={handleContinue}
      onBack={() => router.push(`/onboarding/${companyId}/payment-terms`)}
      isLoading={createSitesMutation.isPending}
      readOnly={isApproved}
    />
  );
}
