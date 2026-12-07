"use client";

import { useState } from "react";
import { Building2, ArrowRight, AlertCircle, Clock } from "lucide-react";
import { useLegalEntityInvitations } from "@/lib/hooks/useVendorNetwork";
import { Button } from "@/components/ui/Button";
import { EntityInvitationModal } from "@/components/dashboard/EntityInvitationModal";
import { cn } from "@/lib/utils";
import type { LegalEntityInvitation } from "@/lib/types";

interface EntityInvitationBannerProps {
  /** Optional companyId filter. When omitted, shows all pending invitations across companies. */
  companyId?: string;
  className?: string;
}

export function EntityInvitationBanner({
  companyId,
  className,
}: EntityInvitationBannerProps) {
  const { data } = useLegalEntityInvitations({ page: 1, limit: 20 });
  const [selectedRelationshipId, setSelectedRelationshipId] = useState<string | null>(null);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | undefined>(undefined);

  const invitations = (data?.data || []).filter((inv: LegalEntityInvitation) => {
    if (!inv) return false;
    if (companyId && inv.companyId && inv.companyId !== companyId) {
      return false;
    }
    const status = (inv.lifecycleStatus || inv.status || "").toLowerCase();
    return status !== "active" && status !== "approved";
  });

  if (invitations.length === 0) return null;

  return (
    <>
      <div className={cn("space-y-2.5", className)}>
        {invitations.map((inv) => {
          const normLifecycle = (inv.lifecycleStatus || "").toLowerCase();
          const normInvStatus = (inv.invitationStatus || "").toLowerCase();
          const isRejected = normLifecycle === "rejected";
          const isPendingApproval =
            normLifecycle === "pending_company_approval" ||
            normInvStatus === "pending_internal_approval";
          const requiredDocCount = (inv.documentRequests || []).filter((r) => r.required).length;
          const submittedDocCount = (inv.documentSubmissions || []).length;
          const pendingDocs = Math.max(0, requiredDocCount - submittedDocCount);

          return (
            <div
              key={inv.vendorEntityRelationshipId}
              className={cn(
                "rounded-2xl border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors",
                isRejected
                  ? "bg-rose-50/70 border-rose-200"
                  : isPendingApproval
                  ? "bg-blue-50/60 border-blue-200"
                  : "bg-emerald-50/50 border-[#00B29A]/30"
              )}
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div
                  className={cn(
                    "h-10 w-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5",
                    isRejected
                      ? "bg-rose-100 text-rose-600"
                      : isPendingApproval
                      ? "bg-blue-100 text-blue-600"
                      : "bg-[#00B29A]/15 text-[#00B29A]"
                  )}
                >
                  {isRejected ? (
                    <AlertCircle className="h-5 w-5" />
                  ) : isPendingApproval ? (
                    <Clock className="h-5 w-5" />
                  ) : (
                    <Building2 className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={cn(
                        "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full",
                        isRejected
                          ? "bg-rose-100 text-rose-700"
                          : isPendingApproval
                          ? "bg-blue-100 text-blue-700"
                          : "bg-[#00B29A]/15 text-[#00B29A]"
                      )}
                    >
                      {isRejected
                        ? "Action Required · Resubmit"
                        : isPendingApproval
                        ? "Pending Company Approval"
                        : "New Legal Entity Invitation"}
                    </span>
                    {inv.companyName && (
                      <span className="text-xs text-muted-foreground">
                        under {inv.companyName}
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-foreground mt-1 truncate">
                    {inv.legalEntity?.legalName || "Legal Entity"}
                  </p>

                  <p className="text-xs text-muted-foreground mt-0.5">
                    {isRejected
                      ? inv.rejectionReason ||
                        "Corrections were requested before approval. Update and resubmit."
                      : isPendingApproval
                      ? `Invitation accepted. Waiting for ${inv.legalEntity?.legalName || "the legal entity"} to complete internal approval.`
                      : [
                          inv.invitationMessage ||
                            inv.message ||
                            "This legal entity has invited your business to transact.",
                          pendingDocs > 0 ? `${pendingDocs} required document${pendingDocs > 1 ? "s" : ""} pending.` : null,
                          inv.requiresSeparateBankDetails ? "Separate banking details requested." : null,
                          inv.requiresSeparatePaymentTerms ? "Separate payment terms requested." : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant={isPendingApproval ? "outline" : "primary"}
                size="sm"
                className={cn(
                  "shrink-0",
                  isRejected && "bg-rose-600 hover:bg-rose-700 text-white",
                  isPendingApproval && "border-blue-300 text-blue-700 hover:bg-blue-100/60"
                )}
                onClick={() => {
                  setSelectedRelationshipId(inv.vendorEntityRelationshipId);
                  setSelectedCompanyId(inv.companyId || companyId);
                }}
              >
                {isRejected
                  ? "Review & Resubmit"
                  : isPendingApproval
                  ? "View Details"
                  : "Review Invitation"}
                <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
              </Button>
            </div>
          );
        })}
      </div>

      <EntityInvitationModal
        relationshipId={selectedRelationshipId}
        open={Boolean(selectedRelationshipId)}
        onOpenChange={(open) => {
          if (!open) setSelectedRelationshipId(null);
        }}
        fallbackCompanyId={selectedCompanyId}
      />
    </>
  );
}
