"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQueries, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getVendorCompanies } from "@/lib/api/vendor";
import { getMyCompanyLegalEntities } from "@/lib/api/vendor-network";
import { useCompany } from "@/lib/hooks/useCompany";
import { queryKeys } from "@/lib/stores/companyStore";
import { cn, getCompanyStatusConfig, getInitials, isStatusActive } from "@/lib/utils";
import { getLifecycleStatusBadge, isLegalEntityActive } from "@/lib/utils/legal-entity";
import type { CompanyRelationship, VendorLegalEntity } from "@/lib/types";

const ENTITY_LIST_PARAMS = { page: 1, limit: 50 } as const;

/**
 * CompanySwitcher
 * Renders the active company and allows switching between connected organizations.
 * For organizations with multiple active legal entities, displays an entity count
 * badge upfront and lets the vendor pick the target legal entity directly inside
 * the switcher rather than unexpectedly landing on a full-page entity gate.
 */
export function CompanySwitcher() {
  const {
    companies,
    activeCompanyId,
    activeCompany,
    activeLegalEntityId,
    switchCompany,
    switchLegalEntity,
    setCompanies,
  } = useCompany();

  const [open, setOpen] = useState(false);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [switchingKey, setSwitchingKey] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: queryKeys.companies(),
    queryFn: getVendorCompanies,
  });

  useEffect(() => {
    if (data) setCompanies(data);
  }, [data, setCompanies]);

  const validCompanies = useMemo(
    () =>
      (companies || []).filter(
        (c) =>
          c.status?.toLowerCase() !== "invited" &&
          c.onboardingStatus !== "invited" &&
          c.nextAction !== "accept_invitation"
      ),
    [companies]
  );

  // Defer legal-entity queries until the switcher dropdown is actually opened
  // (or a specific company is drilled into), avoiding N background requests on
  // every initial page load. The active company's entities are already cached
  // by LegalEntityGate under the same query key.
  const entityQueries = useQueries({
    queries: validCompanies.map((company) => ({
      queryKey: queryKeys.v2LegalEntities(company.companyId, ENTITY_LIST_PARAMS),
      queryFn: () => getMyCompanyLegalEntities(company.companyId, ENTITY_LIST_PARAMS),
      enabled:
        Boolean(company.companyId) &&
        isStatusActive(company.status) &&
        (open || selectedCompanyId === company.companyId) &&
        (company.legalEntityCount == null || company.legalEntityCount > 1 || selectedCompanyId === company.companyId),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const entitiesByCompanyId = useMemo(() => {
    const map: Record<
      string,
      { all: VendorLegalEntity[]; active: VendorLegalEntity[]; isLoading: boolean }
    > = {};
    validCompanies.forEach((company, idx) => {
      const q = entityQueries[idx];
      const all = q?.data?.data ?? [];
      map[company.companyId] = {
        all,
        active: all.filter(isLegalEntityActive),
        isLoading: Boolean(q?.isLoading),
      };
    });
    return map;
  }, [validCompanies, entityQueries]);

  const selectedCompany = useMemo(
    () => validCompanies.find((c) => c.companyId === selectedCompanyId) ?? null,
    [validCompanies, selectedCompanyId]
  );

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSelectedCompanyId(null);
    }
  };

  const handleCompanyClick = async (company: CompanyRelationship) => {
    if (switchingKey) return;

    const entityInfo = entitiesByCompanyId[company.companyId];
    const activeEntities = entityInfo?.active ?? [];
    const knownCount =
      activeEntities.length > 0 ? activeEntities.length : company.legalEntityCount ?? 0;
    const isMultiEntity = isStatusActive(company.status) && knownCount > 1;

    if (isMultiEntity) {
      setSelectedCompanyId(company.companyId);
      return;
    }

    if (company.companyId === activeCompanyId) {
      setOpen(false);
      return;
    }

    setSwitchingKey(company.vendorId);
    try {
      await switchCompany(company.vendorId);
      setOpen(false);
    } finally {
      setSwitchingKey(null);
    }
  };

  const handleEntitySelect = async (
    company: CompanyRelationship,
    entity: VendorLegalEntity,
    allEntities: VendorLegalEntity[]
  ) => {
    if (switchingKey) return;

    const entityName = entity.displayName || entity.legalName;
    const isCurrentContext =
      company.companyId === activeCompanyId &&
      entity.legalEntityId === activeLegalEntityId;

    if (isCurrentContext) {
      setOpen(false);
      setSelectedCompanyId(null);
      return;
    }

    if (company.companyId === activeCompanyId) {
      switchLegalEntity(entity.legalEntityId, entity.relationshipId);
      toast.success(`Switched to ${entityName}`);
      setOpen(false);
      setSelectedCompanyId(null);
      return;
    }

    const key = `${company.vendorId}:${entity.legalEntityId}`;
    setSwitchingKey(key);
    try {
      await switchCompany(company.vendorId, {
        legalEntity: {
          legalEntityId: entity.legalEntityId,
          relationshipId: entity.relationshipId,
          name: entityName,
        },
        legalEntities: allEntities,
      });
      setOpen(false);
      setSelectedCompanyId(null);
    } finally {
      setSwitchingKey(null);
    }
  };

  const activeStatusConfig = activeCompany
    ? getCompanyStatusConfig(
        activeCompany.status,
        activeCompany.approvalStatus,
        activeCompany.nextAction,
        activeCompany.onboardingStatus
      )
    : null;

  const selectedEntityInfo = selectedCompany
    ? entitiesByCompanyId[selectedCompany.companyId]
    : undefined;

  return (
    <DropdownMenu.Root open={open} onOpenChange={handleOpenChange}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border hover:bg-muted/40 transition-colors text-sm font-medium bg-white shadow-2xs group cursor-pointer text-left"
          aria-label="Switch company"
        >
          <span className="truncate max-w-[130px] sm:max-w-[180px] font-semibold text-foreground">
            {activeCompany?.companyName ?? "Select company"}
          </span>
          {activeStatusConfig && (
            <span
              className={cn(
                "text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0",
                activeStatusConfig.color,
                activeStatusConfig.bg
              )}
            >
              {activeStatusConfig.label}
            </span>
          )}
          <ChevronDown
            className="h-3.5 w-3.5 text-muted-foreground shrink-0 group-hover:text-foreground transition-colors ml-0.5"
            aria-hidden="true"
          />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          className="z-50 min-w-[280px] max-w-[330px] rounded-2xl border border-border bg-white shadow-lg p-1.5 animate-in fade-in-0 zoom-in-95"
          sideOffset={6}
        >
          {selectedCompany ? (
            <div>
              <div className="flex items-center gap-2 px-2 py-2 border-b border-border/60 mb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCompanyId(null)}
                  disabled={Boolean(switchingKey)}
                  aria-label="Back to companies"
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {selectedCompany.companyName}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Select a legal entity to open
                  </p>
                </div>
              </div>

              {selectedEntityInfo?.isLoading ? (
                <div className="flex items-center justify-center py-6 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                </div>
              ) : (
                <div className="space-y-1 max-h-[300px] overflow-y-auto">
                  {(selectedEntityInfo?.active ?? []).map((entity) => {
                    const isSelected =
                      selectedCompany.companyId === activeCompanyId &&
                      entity.legalEntityId === activeLegalEntityId;
                    const badge = getLifecycleStatusBadge(entity.lifecycleStatus);
                    const isSwitching =
                      switchingKey ===
                      `${selectedCompany.vendorId}:${entity.legalEntityId}`;

                    return (
                      <DropdownMenu.Item
                        key={entity.legalEntityId}
                        disabled={Boolean(switchingKey)}
                        className={cn(
                          "flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer outline-none transition-colors",
                          isSelected
                            ? "bg-[#00B29A]/10 text-[#00B29A] font-medium"
                            : "hover:bg-muted text-foreground"
                        )}
                        onSelect={(e) => {
                          e.preventDefault();
                          handleEntitySelect(
                            selectedCompany,
                            entity,
                            selectedEntityInfo?.all ?? []
                          );
                        }}
                      >
                        <div
                          className={cn(
                            "h-7 w-7 rounded-lg flex items-center justify-center shrink-0",
                            isSelected
                              ? "bg-[#00B29A]/15 text-[#00B29A]"
                              : "bg-slate-100 text-slate-600"
                          )}
                        >
                          <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-sm leading-tight">
                            {entity.displayName || entity.legalName}
                          </p>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            {entity.code && (
                              <span className="text-[10px] font-medium text-muted-foreground uppercase">
                                {entity.code}
                              </span>
                            )}
                            <span
                              className={cn(
                                "inline-block text-[10px] font-semibold px-1.5 py-0.2 rounded-full",
                                badge.bg,
                                badge.color
                              )}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </div>

                        {isSwitching ? (
                          <Loader2
                            className="h-4 w-4 animate-spin text-[#00B29A] shrink-0"
                            aria-hidden="true"
                          />
                        ) : isSelected ? (
                          <Check
                            className="h-4 w-4 text-[#00B29A] shrink-0"
                            aria-hidden="true"
                          />
                        ) : null}
                      </DropdownMenu.Item>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className="px-3 py-2 text-xs font-medium text-muted-foreground">
                Currently working with
              </div>

              <div className="space-y-1">
                {validCompanies.map((company) => {
                  const isActive = company.companyId === activeCompanyId;
                  const statusConfig = getCompanyStatusConfig(
                    company.status,
                    company.approvalStatus,
                    company.nextAction,
                    company.onboardingStatus
                  );
                  const isSwitching = switchingKey === company.vendorId;
                  const entityInfo = entitiesByCompanyId[company.companyId];
                  const activeEntityCount =
                    (entityInfo?.active.length ?? 0) > 0
                      ? entityInfo.active.length
                      : company.legalEntityCount ?? 0;
                  const hasMultipleEntities =
                    isStatusActive(company.status) && activeEntityCount > 1;

                  return (
                    <DropdownMenu.Item
                      key={company.vendorId || company.companyId}
                      disabled={Boolean(switchingKey)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm cursor-pointer outline-none transition-colors",
                        isActive
                          ? "bg-[#00B29A]/10 text-[#00B29A] font-medium"
                          : "hover:bg-muted text-foreground"
                      )}
                      onSelect={(e) => {
                        e.preventDefault();
                        handleCompanyClick(company);
                      }}
                    >
                      <div
                        className={cn(
                          "h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                          isActive
                            ? "bg-[#00B29A]/15 text-[#00B29A]"
                            : "bg-slate-100 text-slate-700"
                        )}
                      >
                        {getInitials(company.companyName)}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-sm leading-tight">
                          {company.companyName}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          {statusConfig && (
                            <span
                              className={cn(
                                "inline-block text-[10px] font-semibold px-1.5 py-0.2 rounded-full",
                                statusConfig.color,
                                statusConfig.bg
                              )}
                            >
                              {statusConfig.label}
                            </span>
                          )}
                          {hasMultipleEntities && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.2 rounded-full",
                                isActive
                                  ? "bg-[#00B29A]/15 text-[#00B29A]"
                                  : "bg-slate-100 text-slate-600"
                              )}
                            >
                              <Building2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                              {activeEntityCount} entities
                            </span>
                          )}
                        </div>
                      </div>

                      {isSwitching ? (
                        <Loader2
                          className="h-4 w-4 animate-spin text-[#00B29A] shrink-0"
                          aria-hidden="true"
                        />
                      ) : hasMultipleEntities ? (
                        <div className="flex items-center gap-1 shrink-0">
                          {isActive && (
                            <Check
                              className="h-3.5 w-3.5 text-[#00B29A]"
                              aria-hidden="true"
                            />
                          )}
                          <ChevronRight
                            className={cn(
                              "h-4 w-4",
                              isActive ? "text-[#00B29A]" : "text-muted-foreground"
                            )}
                            aria-hidden="true"
                          />
                        </div>
                      ) : isActive ? (
                        <Check
                          className="h-4 w-4 text-[#00B29A] shrink-0"
                          aria-hidden="true"
                        />
                      ) : null}
                    </DropdownMenu.Item>
                  );
                })}
              </div>
            </div>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
