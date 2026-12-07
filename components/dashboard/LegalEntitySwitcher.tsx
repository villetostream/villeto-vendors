"use client";

import { Building2, Check, ChevronDown } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { toast } from "sonner";
import { useCompany } from "@/lib/hooks/useCompany";
import { cn } from "@/lib/utils";
import { getLifecycleStatusBadge, isLegalEntityActive } from "@/lib/utils/legal-entity";

/**
 * LegalEntitySwitcher
 * Compact secondary pill placed beside CompanySwitcher in the TopBar.
 * - Hidden when the active company has <= 1 legal entity so single-entity
 *   workspaces remain visually unchanged.
 * - Keeps CompanySwitcher 100% clean and faithful to the Figma design.
 */
export function LegalEntitySwitcher() {
  const {
    activeCompanyId,
    legalEntities,
    legalEntitiesCompanyId,
    activeLegalEntityId,
    activeLegalEntity,
    switchLegalEntity,
  } = useCompany();

  // Only show when loaded for the current company and there are multiple entities
  if (
    !activeCompanyId ||
    legalEntitiesCompanyId !== activeCompanyId ||
    !Array.isArray(legalEntities) ||
    legalEntities.length <= 1
  ) {
    return null;
  }

  const activeEntities = legalEntities.filter(isLegalEntityActive);
  if (activeEntities.length <= 1) {
    return null;
  }

  return (
    <div className="flex items-center gap-2 min-w-0">
      <span className="text-muted-foreground/40 text-sm select-none hidden sm:inline">/</span>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-border hover:bg-muted/40 transition-colors text-sm font-medium bg-white shadow-2xs group cursor-pointer text-left max-w-[200px] sm:max-w-[240px]"
            aria-label="Switch legal entity"
          >
            <Building2 className="h-3.5 w-3.5 text-[#00B29A] shrink-0" aria-hidden="true" />
            <span className="truncate font-medium text-foreground">
              {activeLegalEntity?.displayName ||
                activeLegalEntity?.legalName ||
                "Select legal entity"}
            </span>
            <ChevronDown
              className="h-3.5 w-3.5 text-muted-foreground shrink-0 group-hover:text-foreground transition-colors"
              aria-hidden="true"
            />
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            className="z-50 min-w-[270px] max-w-[320px] rounded-2xl border border-border bg-white shadow-lg p-1.5 animate-in fade-in-0 zoom-in-95"
            sideOffset={6}
          >
            <div className="px-3 py-2 text-xs font-medium text-muted-foreground">
              Legal entities ({activeEntities.length})
            </div>

            <div className="space-y-1 max-h-[300px] overflow-y-auto">
              {activeEntities.map((entity) => {
                const isSelected = entity.legalEntityId === activeLegalEntityId;
                const badge = getLifecycleStatusBadge(entity.lifecycleStatus);

                return (
                  <DropdownMenu.Item
                    key={entity.legalEntityId}
                    className={cn(
                      "flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm cursor-pointer outline-none transition-colors",
                      isSelected
                        ? "bg-[#00B29A]/10 text-[#00B29A] font-medium"
                        : "hover:bg-muted text-foreground"
                    )}
                    onSelect={() => {
                      if (isSelected) return;
                      switchLegalEntity(entity.legalEntityId, entity.relationshipId);
                      toast.success(`Switched to ${entity.displayName || entity.legalName}`);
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
                      <Building2 className="h-3.5 w-3.5" />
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

                    {isSelected && (
                      <Check className="h-4 w-4 text-[#00B29A] shrink-0" aria-hidden="true" />
                    )}
                  </DropdownMenu.Item>
                );
              })}
            </div>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  );
}
