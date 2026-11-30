"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useOnboardingStore } from "@/lib/stores/onboardingStore";
import { BusinessSitesForm } from "@/components/onboarding/BusinessSitesForm";
import { VendorSiteInput } from "@/lib/types";

export default function SitesPage() {
  const router = useRouter();
  const store = useOnboardingStore();

  const initialSites = useMemo<VendorSiteInput[]>(() => {
    if (store.sites && store.sites.length > 0) {
      return store.sites;
    }
    // No dummy fallback: vendor must explicitly add at least one site
    return [];
  }, [store.sites]);

  const handleContinue = (sites: VendorSiteInput[]) => {
    store.saveSites(sites);
    router.push("/onboarding/documents");
  };

  return (
    <BusinessSitesForm
      initialSites={initialSites}
      onContinue={handleContinue}
      onBack={() => router.push("/onboarding/payment-terms")}
    />
  );
}
