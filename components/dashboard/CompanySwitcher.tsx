"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Check, Loader2 } from "lucide-react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useQuery } from "@tanstack/react-query";
import { getVendorCompanies } from "@/lib/api/vendor";
import { useCompany } from "@/lib/hooks/useCompany";
import { queryKeys } from "@/lib/stores/companyStore";
import { cn, getCompanyStatusConfig, getInitials } from "@/lib/utils";

/**
 * CompanySwitcher
 * Renders the active company and allows switching between connected organizations.
 * Exactly matches Villeto design system.
 */
export function CompanySwitcher() {
  const { companies, activeCompanyId, activeCompany, switchCompany, setCompanies } = useCompany();
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: queryKeys.companies(),
    queryFn: getVendorCompanies,
    staleTime: 1000 * 30,
  });

  useEffect(() => {
    if (data) setCompanies(data);
  }, [data, setCompanies]);

  const handleSwitch = async (vendorId: string, companyId: string) => {
    if (companyId === activeCompanyId || switchingTo) return;
    setSwitchingTo(vendorId);
    try {
      await switchCompany(vendorId);
    } finally {
      setSwitchingTo(null);
    }
  };

  const activeStatusConfig = activeCompany
    ? getCompanyStatusConfig(
        activeCompany.status,
        activeCompany.approvalStatus,
        (activeCompany as any).nextAction,
        activeCompany.onboardingStatus
      )
    : null;

  const validCompanies = (companies || []).filter(
    (c) =>
      c.status?.toLowerCase() !== "invited" &&
      c.onboardingStatus !== "invited" &&
      (c as any).nextAction !== "accept_invitation"
  );

  return (
    <DropdownMenu.Root>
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
          className="z-50 min-w-[260px] rounded-2xl border border-border bg-white shadow-lg p-1.5 animate-in fade-in-0 zoom-in-95"
          sideOffset={6}
        >
          <div className="px-3 py-2 text-xs font-medium text-muted-foreground">
            Currently working with
          </div>

          <div className="space-y-1">
            {validCompanies.map((company) => {
              const isActive = company.companyId === activeCompanyId;
              const statusConfig = getCompanyStatusConfig(
                company.status,
                company.approvalStatus,
                (company as any).nextAction,
                company.onboardingStatus
              );
              const isSwitching = switchingTo === company.vendorId;

              return (
                <DropdownMenu.Item
                  key={company.vendorId || company.companyId}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm cursor-pointer outline-none transition-colors",
                    isActive
                      ? "bg-[#00B29A]/10 text-[#00B29A] font-medium"
                      : "hover:bg-muted text-foreground"
                  )}
                  onSelect={(e) => {
                    e.preventDefault();
                    handleSwitch(company.vendorId, company.companyId);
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
                    {statusConfig && (
                      <span
                        className={cn(
                          "inline-block text-[10px] font-semibold px-1.5 py-0.2 rounded-full mt-0.5",
                          statusConfig.color,
                          statusConfig.bg
                        )}
                      >
                        {statusConfig.label}
                      </span>
                    )}
                  </div>

                  {isSwitching ? (
                    <Loader2
                      className="h-4 w-4 animate-spin text-[#00B29A] shrink-0"
                      aria-hidden="true"
                    />
                  ) : isActive ? (
                    <Check className="h-4 w-4 text-[#00B29A] shrink-0" aria-hidden="true" />
                  ) : null}
                </DropdownMenu.Item>
              );
            })}
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
