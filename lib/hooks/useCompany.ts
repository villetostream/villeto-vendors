"use client";

import { useCallback, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Cookies from "js-cookie";
import { toast } from "sonner";
import { useCompanyStore } from "@/lib/stores/companyStore";
import { useAuthStore } from "@/lib/stores/authStore";
import { useOnboardingStore } from "@/lib/stores/onboardingStore";
import { switchCompany as switchCompanyApi } from "@/lib/api/vendor";
import { AUTH_COOKIE_NAMES, AUTH_COOKIE_OPTIONS } from "@/lib/constants/auth";
import { broadcastAuthEvent, subscribeToAuthBroadcast } from "@/lib/utils/authBroadcast";
import { isStatusActive, hasSubmittedOnboarding } from "@/lib/utils";
import type { OnboardingMode, VendorLegalEntity } from "@/lib/types";

/**
 * useCompany — primary hook for multi-company context.
 *
 * Switching:
 * 1. Calls POST /vendors/me/switch-company
 * 2. Replaces the stored JWT with the fresh one (old token should stop
 *    working server-side from this point — confirm with backend; the
 *    frontend can't fully enforce that on its own)
 * 3. Updates auth + company store from the response's currentVendor
 * 4. Broadcasts the switch to any other open tabs
 * 5. Invalidates every query cached under the previous companyId
 *
 * Cross-tab: if another tab switches company (or logs out), this tab
 * reloads to the dashboard root rather than silently continuing to show
 * whatever it had on screen for a company that's no longer selected
 * anywhere — a hard interrupt, per the "vendor must never be unsure which
 * company they're working with" requirement, not a passive toast.
 */
export function useCompany() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const store = useCompanyStore();
  const { user, setCurrentVendor } = useAuthStore();
  const hydrateFromSession = useOnboardingStore((s) => s.hydrateFromSession);

  useEffect(() => {
    const unsubscribe = subscribeToAuthBroadcast((event) => {
      if (event.type === "logout") {
        window.location.href = "/auth/login";
        return;
      }
      if (event.type === "company-switched" && event.companyId !== store.activeCompanyId) {
        toast.info(`Switched to ${event.companyName} in another tab — refreshing…`);
        window.location.href = "/dashboard";
      }
    });
    return unsubscribe;
  }, [store.activeCompanyId]);

  const switchCompany = useCallback(
    async (
      vendorId: string,
      options?: {
        preventRedirect?: boolean;
        legalEntity?: {
          legalEntityId: string;
          relationshipId?: string | null;
          name?: string;
        };
        legalEntities?: VendorLegalEntity[];
      }
    ) => {
      const prevCompanyId = store.activeCompanyId;

      try {
        const result = await switchCompanyApi(vendorId);

        Cookies.set(AUTH_COOKIE_NAMES.authToken, result.accessToken, AUTH_COOKIE_OPTIONS);

        setCurrentVendor(result.currentVendor, result.companies);
        store.setCompanies(result.companies);
        store.setActive(result.currentVendor.companyId, result.currentVendor.vendorId);

        if (options?.legalEntities && options.legalEntities.length > 0) {
          store.setLegalEntities(result.currentVendor.companyId, options.legalEntities);
        }
        if (options?.legalEntity) {
          store.setActiveLegalEntity(
            options.legalEntity.legalEntityId,
            options.legalEntity.relationshipId ?? null
          );
        }
        
        // Ensure the onboarding store is synced in case they are switching 
        // to a company where they are mid-onboarding or reusing a profile
        hydrateFromSession({
          ...result.currentVendor,
          onboardingMode: (result.onboardingMode || result.currentVendor.onboardingMode) as OnboardingMode,
        });

        broadcastAuthEvent({
          type: "company-switched",
          companyId: result.currentVendor.companyId,
          companyName: result.currentVendor.companyName,
        });

        if (prevCompanyId) {
          queryClient.removeQueries({
            predicate: (query) => query.queryKey.includes(prevCompanyId),
          });
        }
        // Clear any entity-scoped caches from the previous company
        queryClient.removeQueries({ queryKey: ["vendor-portal"] });
        queryClient.removeQueries({ queryKey: ["vendor-network", "v2", "sites"] });
        queryClient.removeQueries({ queryKey: ["vendor-network", "v2", "entity-invitations"] });

        const vendor = result.currentVendor;

        // Active (payment-enabled) → dashboard
        if (isStatusActive(vendor.status)) {
          if (!options?.preventRedirect) router.replace("/dashboard");
          const targetLabel = options?.legalEntity?.name
            ? `${vendor.companyName} (${options.legalEntity.name})`
            : vendor.companyName;
          toast.success(`Now working with ${targetLabel}`);
          return;
        }

        // Vendor has submitted (approvalStatus is set) → /pending to show status
        if (hasSubmittedOnboarding(vendor)) {
          if (!options?.preventRedirect) router.replace("/pending");
          toast.success(`Switched to ${vendor.companyName}`);
          return;
        }

        // Vendor hasn't submitted for this company yet → V2 onboarding wizard
        if (!options?.preventRedirect) router.replace(`/onboarding/${vendor.companyId}`);
        toast.success(`Switched to ${vendor.companyName}`);
      } catch {
        toast.error("Couldn't switch company. Please try again.");
      }
    },
    [queryClient, router, setCurrentVendor, store, hydrateFromSession]
  );

  const switchLegalEntity = useCallback(
    (legalEntityId: string, relationshipId?: string | null) => {
      const target = (store.legalEntities || []).find(
        (e) => e.legalEntityId === legalEntityId
      );
      const resolvedRelationshipId =
        relationshipId ?? target?.relationshipId ?? null;

      store.setActiveLegalEntity(legalEntityId, resolvedRelationshipId);

      // Reset & refetch all entity-scoped queries so every page (Dashboard,
      // Orders, Invoices, Profile, Settings, Sites, Documents) immediately
      // refetches with the new X-Villeto-Legal-Entity header.
      queryClient.resetQueries({ queryKey: ["vendor-portal"] });
      queryClient.resetQueries({ queryKey: ["vendor-network", "v2", "sites"] });
      queryClient.resetQueries({ queryKey: ["vendor-network", "me", "payment-terms"] });
      queryClient.invalidateQueries({
        queryKey: ["vendor-network", "v2", "companies"],
        refetchType: "active",
      });
      queryClient.invalidateQueries({
        queryKey: ["vendor-network", "me", "companies"],
        refetchType: "active",
      });
    },
    [queryClient, store]
  );

  const activeLegalEntity =
    (store.legalEntities || []).find(
      (e) => e && e.legalEntityId === store.activeLegalEntityId
    ) ?? null;

  return {
    activeCompanyId: store.activeCompanyId,
    activeVendorId: store.activeVendorId,
    companies: store.companies,
    activeCompany: (store.companies || []).find((c) => c && c.companyId === store.activeCompanyId) ?? null,
    isLoadingCompanies: store.isLoadingCompanies,
    setCompanies: store.setCompanies,
    legalEntities: store.legalEntities,
    legalEntitiesCompanyId: store.legalEntitiesCompanyId,
    activeLegalEntityId: store.activeLegalEntityId,
    activeRelationshipId: store.activeRelationshipId,
    activeLegalEntity,
    isLoadingLegalEntities: store.isLoadingLegalEntities,
    setLegalEntities: store.setLegalEntities,
    setActiveLegalEntity: store.setActiveLegalEntity,
    clearLegalEntity: store.clearLegalEntity,
    switchCompany,
    switchLegalEntity,
    currentUser: user,
  };
}
