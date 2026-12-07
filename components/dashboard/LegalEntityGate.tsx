"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Building2, ArrowRight, Search, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useCompany } from "@/lib/hooks/useCompany";
import { setClientLegalEntityId } from "@/lib/api/client";
import { useMyCompanyLegalEntities } from "@/lib/hooks/useVendorNetwork";
import {
  getLifecycleStatusBadge,
  resolveEntitySelectionState,
} from "@/lib/utils/legal-entity";
import { PageSpinner } from "@/components/ui/Spinner";
import { Input } from "@/components/ui/Input";
import { EntityInvitationBanner } from "@/components/dashboard/EntityInvitationBanner";
import { cn } from "@/lib/utils";

/**
 * LegalEntityGate
 * Ensures every dashboard view is scoped to a valid X-Villeto-Legal-Entity:
 * - Single active entity: auto-selects silently so the UX is unchanged.
 * - Multiple active entities: gates the dashboard behind a clean entity
 *   selection screen until the vendor clicks which legal entity to view.
 * - Always keeps /companies accessible so vendors can manage organizations
 *   and invitations at any time.
 */
export function LegalEntityGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    activeCompanyId,
    activeCompany,
    activeLegalEntityId,
    activeRelationshipId,
    setLegalEntities,
    setActiveLegalEntity,
    switchLegalEntity,
  } = useCompany();

  const [search, setSearch] = useState("");

  const {
    data: entitiesResponse,
    isLoading,
    isError,
  } = useMyCompanyLegalEntities(
    activeCompanyId || "",
    { page: 1, limit: 50 },
    { enabled: Boolean(activeCompanyId) }
  );

  const entities = entitiesResponse?.data || [];

  useEffect(() => {
    if (activeCompanyId && entitiesResponse) {
      setLegalEntities(activeCompanyId, entities);
    }
  }, [activeCompanyId, entitiesResponse, entities, setLegalEntities]);

  const resolution = resolveEntitySelectionState(entities, activeLegalEntityId);

  // Auto-select single active entity silently & keep relationshipId synced
  useEffect(() => {
    if (!activeCompanyId || isLoading || isError) return;

    if (resolution.mode === "auto_select" && resolution.autoSelectEntity) {
      const target = resolution.autoSelectEntity;
      if (
        activeLegalEntityId !== target.legalEntityId ||
        activeRelationshipId !== target.relationshipId
      ) {
        setActiveLegalEntity(target.legalEntityId, target.relationshipId);
      }
    } else if (
      resolution.mode === "selected" &&
      resolution.selectedEntity
    ) {
      setClientLegalEntityId(resolution.selectedEntity.legalEntityId);
      if (activeRelationshipId !== resolution.selectedEntity.relationshipId) {
        setActiveLegalEntity(
          resolution.selectedEntity.legalEntityId,
          resolution.selectedEntity.relationshipId
        );
      }
    }
  }, [
    activeCompanyId,
    isLoading,
    isError,
    resolution,
    activeLegalEntityId,
    activeRelationshipId,
    setActiveLegalEntity,
  ]);

  // Organizations page is always accessible even before choosing an entity
  const isExemptRoute = pathname?.startsWith("/companies");

  // While loading entities for a company that has no selected entity yet,
  // avoid firing unscoped dashboard queries prematurely.
  if (activeCompanyId && isLoading && !isExemptRoute && !activeLegalEntityId) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <PageSpinner />
      </div>
    );
  }

  // If we're auto-selecting a single entity, wait one tick until cookie/store is set
  if (
    activeCompanyId &&
    !isLoading &&
    !isError &&
    !isExemptRoute &&
    resolution.mode === "auto_select" &&
    activeLegalEntityId !== resolution.autoSelectEntity?.legalEntityId
  ) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <PageSpinner />
      </div>
    );
  }

  // Multi-entity gate: block dashboard until vendor explicitly chooses an entity
  if (
    activeCompanyId &&
    !isLoading &&
    !isError &&
    !isExemptRoute &&
    resolution.mode === "selection_required"
  ) {
    const filtered = resolution.activeEntities.filter((e) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (e.legalName || "").toLowerCase().includes(q) ||
        (e.displayName || "").toLowerCase().includes(q) ||
        (e.code || "").toLowerCase().includes(q)
      );
    });

    return (
      <div className="max-w-3xl mx-auto py-8 px-2 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#00B29A]">
            {activeCompany?.companyName || "Select Workspace"}
          </p>
          <h1 className="text-2xl font-bold text-foreground">
            Choose a Legal Entity
          </h1>
          <p className="text-sm text-muted-foreground">
            You transact with multiple legal entities under{" "}
            <span className="font-medium text-foreground">
              {activeCompany?.companyName || "this organization"}
            </span>
            . Select one below to view its orders, invoices, and settings.
          </p>
        </div>

        {resolution.activeEntities.length > 4 && (
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              placeholder="Search legal entities..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-10 bg-white border-dashboard-border"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filtered.map((entity) => {
            const badge = getLifecycleStatusBadge(entity.lifecycleStatus);
            const capabilities = [
              entity.purchasingEnabled ? "Purchasing" : null,
              entity.invoicingEnabled ? "Invoicing" : null,
              entity.paymentEnabled ? "Payments" : null,
            ].filter(Boolean);

            return (
              <button
                key={entity.legalEntityId}
                type="button"
                onClick={() => {
                  switchLegalEntity(entity.legalEntityId, entity.relationshipId);
                  toast.success(
                    `Now working with ${entity.displayName || entity.legalName}`
                  );
                }}
                className="group text-left bg-white rounded-2xl border border-dashboard-border p-5 hover:border-[#00B29A] hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-xl bg-[#00B29A]/10 text-[#00B29A] flex items-center justify-center shrink-0 group-hover:bg-[#00B29A] group-hover:text-white transition-colors">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-base text-foreground group-hover:text-[#00B29A] transition-colors truncate">
                        {entity.displayName || entity.legalName}
                      </p>
                      {entity.code && (
                        <p className="text-xs text-muted-foreground uppercase tracking-wide mt-0.5">
                          {entity.code}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0",
                      badge.bg,
                      badge.color
                    )}
                  >
                    <span className={cn("h-1.5 w-1.5 rounded-full", badge.dot)} />
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-dashboard-border/60">
                  <div className="flex flex-wrap gap-1.5">
                    {capabilities.length > 0 ? (
                      capabilities.map((cap) => (
                        <span
                          key={cap}
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground bg-slate-50 px-2 py-0.5 rounded-md border border-slate-200/70"
                        >
                          <CheckCircle2 className="h-3 w-3 text-[#00B29A]" />
                          {cap}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        Open workspace
                      </span>
                    )}
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-[#00B29A] group-hover:translate-x-0.5 transition-all shrink-0" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Surface any pending/rejected entity invitations for this company right below */}
        <EntityInvitationBanner companyId={activeCompanyId} />
      </div>
    );
  }

  return <div key={activeLegalEntityId || "unscoped"}>{children}</div>;
}
