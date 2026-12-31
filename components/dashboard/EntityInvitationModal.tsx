"use client";

import { useState, useRef } from "react";
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  Upload,
  FileText,
  CreditCard,
  Clock,
  MapPin,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";
import {
  useLegalEntityInvitationDetail,
  useAcceptLegalEntityInvitation,
  useDeclineLegalEntityInvitation,
  useCompanyPaymentTermOptions,
  useSaveCompanyPaymentTerm,
  useSaveV2BankingDetails,
  useSavedBankAccounts,
} from "@/lib/hooks/useVendorNetwork";
import { uploadV2Document } from "@/lib/api/vendor-network";
import { useCompany } from "@/lib/hooks/useCompany";
import { getLifecycleStatusBadge } from "@/lib/utils/legal-entity";
import { validateUploadFile } from "@/lib/security/upload";

interface EntityInvitationModalProps {
  relationshipId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fallbackCompanyId?: string;
}

export function EntityInvitationModal({
  relationshipId,
  open,
  onOpenChange,
  fallbackCompanyId,
}: EntityInvitationModalProps) {
  const { activeCompanyId } = useCompany();
  const {
    data: invitation,
    isLoading,
    refetch,
  } = useLegalEntityInvitationDetail(relationshipId || "", {
    enabled: open && Boolean(relationshipId),
  });

  const acceptMutation = useAcceptLegalEntityInvitation();
  const declineMutation = useDeclineLegalEntityInvitation();
  const saveBankMutation = useSaveV2BankingDetails();
  const saveTermsMutation = useSaveCompanyPaymentTerm();

  const resolvedCompanyId =
    invitation?.companyId || fallbackCompanyId || activeCompanyId || "";
  const legalEntityId = invitation?.legalEntity?.legalEntityId || "";

  const { data: termOptions = [] } = useCompanyPaymentTermOptions(
    invitation?.requiresSeparatePaymentTerms ? resolvedCompanyId : "",
    legalEntityId || undefined,
    { enabled: open && Boolean(invitation?.requiresSeparatePaymentTerms) }
  );
  const { data: savedBanks = [] } = useSavedBankAccounts({
    enabled: open && Boolean(invitation?.requiresSeparateBankDetails),
  });

  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [missingKeys, setMissingKeys] = useState<string[]>([]);
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const [declineReason, setDeclineReason] = useState("");

  // Separate banking state
  const [bankSavedLocal, setBankSavedLocal] = useState(false);
  const [bankName, setBankName] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  // Separate payment terms state
  const [termsSavedLocal, setTermsSavedLocal] = useState(false);
  const [selectedTermOptionId, setSelectedTermOptionId] = useState("");
  const [customTermName, setCustomTermName] = useState("");
  const [customTermDays, setCustomTermDays] = useState("");

  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const resetLocalState = () => {
    setMissingKeys([]);
    setShowDeclineForm(false);
    setDeclineReason("");
    setBankSavedLocal(false);
    setTermsSavedLocal(false);
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetLocalState();
    }
    onOpenChange(nextOpen);
  };

  const documentRequests = invitation?.documentRequests || [];
  const documentSubmissions = invitation?.documentSubmissions || [];

  const getSubmissionForKey = (key: string) =>
    documentSubmissions.find(
      (s) => s.requestKey === key || s.documentType === key
    );

  const handleFileUpload = async (requestKey: string, file: File) => {
    if (!resolvedCompanyId || !relationshipId) {
      toast.error("Missing company or relationship context for upload.");
      return;
    }

    const validation = await validateUploadFile(file, "document");
    if (!validation.valid) {
      toast.error(validation.error || "Invalid file.");
      return;
    }

    setUploadingKey(requestKey);
    try {
      await uploadV2Document(resolvedCompanyId, requestKey, file, undefined, {
        relationshipId,
        requestKey,
        legalEntityId: legalEntityId || undefined,
      });
      // Always reload canonical invitation details to verify documentSubmissions
      await refetch();
      setMissingKeys((prev) => prev.filter((k) => k !== requestKey));
      toast.success("Document uploaded.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to upload document.");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSaveBankDetails = async () => {
    if (!resolvedCompanyId || !relationshipId) return;
    if (!bankName.trim() || !accountName.trim() || !accountNumber.trim()) {
      toast.error("Please fill in bank name, account name, and account number.");
      return;
    }
    try {
      await saveBankMutation.mutateAsync({
        companyId: resolvedCompanyId,
        payload: {
          bankName: bankName.trim(),
          bankCode: bankCode.trim() || "000",
          accountName: accountName.trim(),
          accountNumber: accountNumber.trim(),
          relationshipId,
        },
        legalEntityId: legalEntityId || undefined,
      });
      setBankSavedLocal(true);
      await refetch();
      toast.success("Banking details saved for this legal entity.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save banking details.");
    }
  };

  const handleSavePaymentTerm = async () => {
    if (!resolvedCompanyId || !relationshipId) return;
    const payload = selectedTermOptionId
      ? { optionId: selectedTermOptionId, relationshipId }
      : {
          name: customTermName.trim(),
          days: Number(customTermDays),
          relationshipId,
        };

    if (!selectedTermOptionId && (!customTermName.trim() || !Number.isFinite(Number(customTermDays)))) {
      toast.error("Please select a payment term option or provide custom terms.");
      return;
    }

    try {
      await saveTermsMutation.mutateAsync({
        companyId: resolvedCompanyId,
        payload,
        legalEntityId: legalEntityId || undefined,
      });
      setTermsSavedLocal(true);
      await refetch();
      toast.success("Payment terms saved for this legal entity.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save payment terms.");
    }
  };

  const handleAccept = async () => {
    if (!relationshipId) return;
    setMissingKeys([]);
    try {
      await acceptMutation.mutateAsync({
        relationshipId,
        confirm: true,
        legalEntityId: legalEntityId || undefined,
      });
      toast.success(
        `Submitted invitation response for ${invitation?.legalEntity?.legalName || "legal entity"}.`
      );
      handleClose(false);
    } catch (err: any) {
      if (err?.code === "REQUIRED_DOCUMENTS_MISSING") {
        const missing = Array.isArray(err.missingRequests) ? err.missingRequests : [];
        setMissingKeys(missing);
        toast.error("Please upload all required documents before accepting.");
        return;
      }
      toast.error(err?.message || "Unable to accept invitation.");
    }
  };

  const handleDecline = async () => {
    if (!relationshipId) return;
    if (!declineReason.trim()) {
      toast.error("Please provide a reason for declining.");
      return;
    }
    try {
      await declineMutation.mutateAsync({
        relationshipId,
        reason: declineReason.trim(),
        legalEntityId: legalEntityId || undefined,
      });
      toast.success("Invitation declined.");
      handleClose(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to decline invitation.");
    }
  };

  const normLifecycle = (invitation?.lifecycleStatus || "").toLowerCase();
  const normInvStatus = (invitation?.invitationStatus || "").toLowerCase();
  const isPendingCompanyApproval =
    normLifecycle === "pending_company_approval" ||
    normInvStatus === "pending_internal_approval";
  const isReadOnly =
    isPendingCompanyApproval ||
    normLifecycle === "active" ||
    normLifecycle === "suspended" ||
    normLifecycle === "inactive";
  const isResubmit =
    normLifecycle === "rejected" ||
    Boolean(invitation?.rejectionReason);
  const badge = getLifecycleStatusBadge(invitation?.lifecycleStatus);

  const allRequiredDocsSupplied = documentRequests
    .filter((r) => r.required)
    .every((r) => Boolean(getSubmissionForKey(r.key)));

  const invitationMessage =
    invitation?.invitationMessage || invitation?.message || null;

  // Group siteAssignments by vendorSiteId so one site with 3 purposes
  // renders as a single card with all 3 purpose chips.
  const groupedSites = (() => {
    const map = new Map<
      string,
      {
        vendorSiteId: string;
        name: string;
        code?: string;
        isPrimary?: boolean;
        purposes: string[];
      }
    >();
    for (const sa of invitation?.siteAssignments || []) {
      const id = sa.vendorSiteId || sa.site?.vendorSiteId || "";
      if (!id) continue;
      const existing = map.get(id);
      const nextPurposes = [
        ...(sa.purposes || []),
        ...(sa.purpose ? [sa.purpose] : []),
      ];
      if (existing) {
        for (const p of nextPurposes) {
          if (!existing.purposes.includes(p)) existing.purposes.push(p);
        }
      } else {
        map.set(id, {
          vendorSiteId: id,
          name: sa.site?.name || sa.siteName || sa.site?.code || sa.siteCode || "Assigned Site",
          code: sa.site?.code || sa.siteCode,
          isPrimary: sa.site?.isPrimary,
          purposes: Array.from(new Set(nextPurposes)),
        });
      }
    }
    return Array.from(map.values());
  })();

  const formatPurpose = (p: string) => {
    const norm = p.toLowerCase();
    if (norm === "remit_to") return "Payment (Remit To)";
    return p.replace(/_/g, " ");
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0 rounded-2xl">
        <div className="px-6 py-5 border-b border-dashboard-border bg-slate-50/70">
          <div className="flex items-start justify-between gap-4 pr-10">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#00B29A]/15 text-[#00B29A] flex items-center justify-center shrink-0">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <DialogTitle className="text-lg font-bold text-foreground">
                  {invitation?.legalEntity?.legalName || "Legal Entity Invitation"}
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                  {invitation?.companyName
                    ? `Invited under ${invitation.companyName}`
                    : "Review requirements to transact with this legal entity."}
                </DialogDescription>
              </div>
            </div>
            {invitation && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full shrink-0",
                  badge.bg,
                  badge.color
                )}
              >
                <span className={cn("h-1.5 w-1.5 rounded-full", badge.dot)} />
                {badge.label}
              </span>
            )}
          </div>
        </div>

        <div className="p-6 space-y-5">
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin text-[#00B29A]" />
              <span className="text-sm">Loading invitation details…</span>
            </div>
          ) : !invitation ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Invitation details could not be loaded.
            </div>
          ) : (
            <>
              {/* Pending company approval banner */}
              {isPendingCompanyApproval && (
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-3">
                  <Clock className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                  <div className="text-xs text-blue-800 space-y-1">
                    <p className="font-semibold text-blue-900">
                      Invitation Accepted · Pending Internal Approval
                    </p>
                    <p>
                      You have submitted your acceptance for{" "}
                      <span className="font-medium">
                        {invitation.legalEntity?.legalName}
                      </span>
                      . Once their team approves this relationship, it will become active in your legal entity switcher.
                    </p>
                  </div>
                </div>
              )}

              {/* Rejection / correction banner */}
              {(invitation.rejectionReason || invitation.decisionNote) && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
                  <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />
                  <div className="text-xs text-rose-800 space-y-1">
                    <p className="font-semibold text-rose-900">Corrections Requested</p>
                    <p>{invitation.rejectionReason || invitation.decisionNote}</p>
                  </div>
                </div>
              )}

              {/* Invitation message */}
              {invitationMessage && (
                <div className="p-4 rounded-xl bg-slate-50 border border-dashboard-border text-sm text-foreground">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                    Message from Legal Entity
                  </p>
                  <p>{invitationMessage}</p>
                </div>
              )}

              {/* Commercial Terms & Banking Reuse Summary */}
              {(invitation.paymentTermsName ||
                (!invitation.requiresSeparatePaymentTerms &&
                  !invitation.requiresSeparateBankDetails)) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-dashboard-border bg-white">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Payment Terms
                    </p>
                    <p className="text-sm font-semibold text-foreground mt-1">
                      {invitation.paymentTermsName
                        ? `${invitation.paymentTermsName}${
                            typeof invitation.paymentTermsDays === "number"
                              ? ` (${invitation.paymentTermsDays} days)`
                              : ""
                          }`
                        : invitation.requiresSeparatePaymentTerms
                        ? "Separate selection required"
                        : "Reused from company profile"}
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-dashboard-border bg-white">
                    <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      Banking Details
                    </p>
                    <p className="text-sm font-semibold text-foreground mt-1">
                      {invitation.requiresSeparateBankDetails
                        ? "Separate bank account required"
                        : "Reused from company profile"}
                    </p>
                  </div>
                </div>
              )}

              {/* Assigned Sites (grouped by vendorSiteId) */}
              {groupedSites.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#00B29A]" />
                    Assigned Business Sites ({groupedSites.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {groupedSites.map((site) => (
                      <div
                        key={site.vendorSiteId}
                        className="p-3.5 rounded-xl border border-dashboard-border bg-white text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-foreground truncate">
                              {site.name}
                            </p>
                            {site.code && (
                              <p className="text-[11px] text-muted-foreground uppercase">
                                {site.code}
                              </p>
                            )}
                          </div>
                          {site.isPrimary && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#E8FAF6] text-[#00A88F] border border-[#B2EFE5] shrink-0">
                              Primary
                            </span>
                          )}
                        </div>
                        {site.purposes.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {site.purposes.map((p) => (
                              <span
                                key={p}
                                className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 capitalize text-[10px] font-medium"
                              >
                                {formatPurpose(p)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Requested Documents */}
              {documentRequests.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-[#00B29A]" />
                    Requested Documents
                  </h3>
                  <div className="space-y-2">
                    {documentRequests.map((req) => {
                      const submission = getSubmissionForKey(req.key);
                      const isMissing = missingKeys.includes(req.key);
                      const isUploading = uploadingKey === req.key;

                      return (
                        <div
                          key={req.key}
                          className={cn(
                            "p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                            isMissing
                              ? "border-rose-300 bg-rose-50/60"
                              : submission
                              ? "border-emerald-200 bg-emerald-50/40"
                              : "border-dashboard-border bg-white"
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium text-foreground">
                                {req.label}
                              </span>
                              {req.required && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                                  Required
                                </span>
                              )}
                              {submission && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Supplied
                                </span>
                              )}
                            </div>
                            {submission?.originalName && (
                              <p className="text-xs text-muted-foreground truncate mt-0.5">
                                {submission.originalName}
                              </p>
                            )}
                            {isMissing && (
                              <p className="text-xs text-rose-600 font-medium mt-0.5">
                                This required document must be uploaded before accepting.
                              </p>
                            )}
                          </div>

                          {!isReadOnly && (
                            <div className="shrink-0">
                              <input
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,.webp"
                                className="hidden"
                                ref={(el) => {
                                  fileInputRefs.current[req.key] = el;
                                }}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleFileUpload(req.key, file);
                                  e.target.value = "";
                                }}
                              />
                              <Button
                                type="button"
                                variant={submission ? "outline" : "primary"}
                                size="sm"
                                loading={isUploading}
                                onClick={() => fileInputRefs.current[req.key]?.click()}
                              >
                                <Upload className="h-3.5 w-3.5 mr-1.5" />
                                {submission ? "Replace" : "Upload"}
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Separate Banking Details */}
              {invitation.requiresSeparateBankDetails && (
                <div className="p-4 rounded-xl border border-dashboard-border bg-slate-50/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5 text-[#00B29A]" />
                      Separate Banking Details Required
                    </h3>
                    {(invitation.hasSubmittedSeparateBankDetails || bankSavedLocal) && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Saved
                      </span>
                    )}
                  </div>

                  {savedBanks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {savedBanks.map((b) => (
                        <button
                          key={b.bankOptionId}
                          type="button"
                          onClick={() => {
                            setBankName(b.bankName);
                            setBankCode(b.bankCode);
                            setAccountName(b.accountName);
                          }}
                          className="text-xs px-2.5 py-1 rounded-lg border border-dashboard-border bg-white hover:border-[#00B29A] transition-colors cursor-pointer"
                        >
                          Use {b.bankName} ({b.maskedAccountNumber})
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      placeholder="Bank name"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    />
                    <Input
                      placeholder="Bank code (e.g. 058)"
                      value={bankCode}
                      onChange={(e) => setBankCode(e.target.value)}
                    />
                    <Input
                      placeholder="Account name"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                    />
                    <Input
                      placeholder="Account number"
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value)}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={saveBankMutation.isPending}
                    onClick={handleSaveBankDetails}
                  >
                    Save Entity Banking Details
                  </Button>
                </div>
              )}

              {/* Separate Payment Terms */}
              {invitation.requiresSeparatePaymentTerms && (
                <div className="p-4 rounded-xl border border-dashboard-border bg-slate-50/40 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#00B29A]" />
                      Separate Payment Terms Required
                    </h3>
                    {(invitation.hasSubmittedSeparatePaymentTerms || termsSavedLocal) && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Saved
                      </span>
                    )}
                  </div>

                  {termOptions.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {termOptions.map((opt) => (
                        <button
                          key={opt.vendorPaymentTermOptionId}
                          type="button"
                          onClick={() => setSelectedTermOptionId(opt.vendorPaymentTermOptionId)}
                          className={cn(
                            "p-3 rounded-xl border text-left transition-colors cursor-pointer",
                            selectedTermOptionId === opt.vendorPaymentTermOptionId
                              ? "border-[#00B29A] bg-[#00B29A]/10"
                              : "border-dashboard-border bg-white hover:bg-muted/40"
                          )}
                        >
                          <p className="text-sm font-semibold text-foreground">{opt.name}</p>
                          <p className="text-xs text-muted-foreground">{opt.days} days</p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <Input
                        placeholder="Term name (e.g. Net 30)"
                        value={customTermName}
                        onChange={(e) => setCustomTermName(e.target.value)}
                      />
                      <Input
                        type="number"
                        min={0}
                        placeholder="Days (e.g. 30)"
                        value={customTermDays}
                        onChange={(e) => setCustomTermDays(e.target.value)}
                      />
                    </div>
                  )}

                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={saveTermsMutation.isPending}
                    onClick={handleSavePaymentTerm}
                  >
                    Save Entity Payment Terms
                  </Button>
                </div>
              )}

              {/* Decline reason form */}
              {showDeclineForm && (
                <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 space-y-3">
                  <p className="text-xs font-semibold text-rose-900">
                    Declining this invitation is permanent for {invitation.legalEntity.legalName}. Please provide a reason:
                  </p>
                  <textarea
                    rows={3}
                    value={declineReason}
                    onChange={(e) => setDeclineReason(e.target.value)}
                    placeholder="e.g. We cannot support this legal entity at this time."
                    className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowDeclineForm(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      loading={declineMutation.isPending}
                      onClick={handleDecline}
                      className="bg-rose-600 hover:bg-rose-700 text-white"
                    >
                      <XCircle className="h-3.5 w-3.5 mr-1.5" />
                      Confirm Decline
                    </Button>
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              {isReadOnly ? (
                <div className="pt-3 border-t border-dashboard-border flex items-center justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleClose(false)}
                  >
                    Close
                  </Button>
                </div>
              ) : !showDeclineForm ? (
                <div className="pt-3 border-t border-dashboard-border flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowDeclineForm(true)}
                    className="text-rose-600 border-rose-200 hover:bg-rose-50"
                  >
                    Decline Invitation
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    loading={acceptMutation.isPending}
                    disabled={documentRequests.length > 0 && !allRequiredDocsSupplied}
                    onClick={handleAccept}
                  >
                    {isResubmit ? "Resubmit for Approval" : "Accept Invitation"}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
