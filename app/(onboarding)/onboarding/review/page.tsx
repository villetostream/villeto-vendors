"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ArrowRight } from "lucide-react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import {
  Dialog, DialogContent, DialogTitle,
} from "@/components/ui/Modal";
import { useOnboardingStore } from "@/lib/stores/onboardingStore";
import { submitOnboarding, getOnboardingReview } from "@/lib/api/onboarding";
import { toast } from "sonner";
import { cn, formatDate } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/stores/companyStore";

export default function ReviewPage() {
  const router = useRouter();
  const store = useOnboardingStore();
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  const uploadedDocs = store.documents.filter((d) => d.uploaded);

  useEffect(() => {
    let isMounted = true;
    getOnboardingReview()
      .then((result) => {
        if (!isMounted) return;
        if (result.submitted) {
          // Vendor already submitted (e.g. navigated back after success) —
          // don't let them re-submit, send them to the status page instead.
          toast.info("You've already submitted your information for review.");
          router.replace("/pending");
          return;
        }
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch review data", err);
        if (isMounted) setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleSubmit = async () => {
    if (!confirmed) return;
    setSubmitting(true);
    try {
      await submitOnboarding();
      queryClient.invalidateQueries({ queryKey: queryKeys.companies() });
      setShowSuccess(true);
    } catch (err: unknown) {
      toast.error((err as { message?: string })?.message ?? "Submission failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const [isNavigating, setIsNavigating] = useState(false);

  const handleSuccessClose = () => {
    setIsNavigating(true);
    setShowSuccess(false);
    router.push("/pending");
  };

  return (
    <>
      <div className="w-full max-w-2xl flex flex-col h-full min-h-0 px-4 pt-2 pb-6 mx-auto">
        {/* Form card — flex-1 min-h-0 allows it to shrink to fit the screen, overflow-hidden clips corners */}
        <div className="bg-white rounded-2xl shadow-sm border border-border/50 mb-6 flex flex-col flex-1 min-h-0 overflow-hidden">
          
          {/* Fixed header inside the card */}
          <div className="shrink-0 p-8 pb-4 border-b border-border/30 bg-white relative z-10">
            <h2 className="text-2xl font-bold text-foreground mb-1">
              Review &amp; Submit
            </h2>
            <p className="text-sm text-muted-foreground">
              Please confirm your details are correct.
            </p>
          </div>

          {/* Scrollable form area */}
          <div className="flex-1 overflow-y-auto p-8 pt-6">
          {isLoading ? (
            <div className="flex justify-center items-center py-12">
              <Spinner className="h-8 w-8" />
            </div>
          ) : (
            <>
              {/* Summary card */}
          <div className="rounded-xl border border-border p-5 space-y-4 mb-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Business Name</p>
                <p className="text-sm font-medium mt-0.5">
                  {store.businessIdentity.business_name ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Registration Number</p>
                <p className="text-sm font-medium mt-0.5">
                  {store.businessIdentity.registration_number ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Bank</p>
                <p className="text-sm font-medium mt-0.5">
                  {store.banking.bank_name ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Account Number</p>
                <p className="text-sm font-medium mt-0.5">
                  {store.banking.account_number ?? "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Account Name</p>
                <p className="text-sm font-medium mt-0.5">
                  {store.banking.account_name ?? "—"}
                </p>
              </div>
            </div>
          </div>

          {/* Payment Terms */}
          <div className="rounded-xl border border-border p-5 space-y-4 mb-5">
            <p className="text-sm font-semibold">Payment Terms</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Preferred Arrangement</p>
                <p className="text-sm font-medium mt-0.5">
                  {store.paymentTerms?.arrangement || "—"}
                </p>
              </div>
              {store.paymentTerms?.period && (
                <div>
                  <p className="text-xs text-muted-foreground">Payment Period</p>
                  <p className="text-sm font-medium mt-0.5">
                    {store.paymentTerms.period === "Other" && store.paymentTerms.customPeriod
                      ? store.paymentTerms.customPeriod
                      : store.paymentTerms.period}
                  </p>
                </div>
              )}
              {store.paymentTerms?.advancePercentage !== undefined && (
                <div>
                  <p className="text-xs text-muted-foreground">Advance Payment</p>
                  <p className="text-sm font-medium mt-0.5">
                    {store.paymentTerms.advancePercentage}%
                  </p>
                </div>
              )}
              {store.paymentTerms?.notes && (
                <div className="sm:col-span-2">
                  <p className="text-xs text-muted-foreground">Additional Terms or Notes</p>
                  <p className="text-sm font-medium mt-0.5 whitespace-pre-wrap">
                    {store.paymentTerms.notes}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Business Sites */}
          {store.sites && store.sites.length > 0 && (
            <div className="rounded-xl border border-border p-5 mb-5">
              <p className="text-sm font-semibold mb-3">Business Site(s)</p>
              <div className="space-y-3">
                {store.sites.map((site, idx) => (
                  <div
                    key={`${site.code}-${idx}`}
                    className="p-3.5 rounded-lg border border-border/50 bg-slate-50/50 flex items-center justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold text-foreground">
                          {site.code}
                        </span>
                        {site.isPrimary && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#E8FAF6] text-[#00A88F] border border-[#B2EFE5]">
                            Primary
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-foreground truncate">
                        {site.name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {[
                          site.address || site.addressLine1,
                          site.city,
                          site.stateOrProvince,
                          site.countryCode,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Documents */}
          {uploadedDocs.length > 0 && (
            <div className="rounded-xl border border-border p-5 mb-5">
              <p className="text-sm font-semibold mb-3">Documents</p>
              <div className="space-y-2.5">
                {uploadedDocs.map((doc) => {
                  const dateDetails = [
                    doc.issuedAt
                      ? doc.type === "certificate_of_incorporation"
                        ? `Date of Incorporation: ${formatDate(doc.issuedAt)}`
                        : `Issued: ${formatDate(doc.issuedAt)}`
                      : null,
                    doc.noExpiry
                      ? "No expiry date"
                      : doc.expiresAt
                      ? `Expires: ${formatDate(doc.expiresAt)}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <div key={doc.type} className="flex items-center justify-between gap-3 py-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{doc.file_name}</p>
                          <p className="text-xs text-muted-foreground">
                            {doc.label}
                            {dateDetails ? ` · ${dateDetails}` : ""}
                          </p>
                        </div>
                      </div>
                      {doc.url && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-foreground hover:bg-muted transition-colors shrink-0"
                        >
                          View
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Legal consent */}
          <div
            className={cn(
              "flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition-colors",
              confirmed
                ? "border-primary/40 bg-primary/5"
                : "border-border hover:border-primary/30"
            )}
            onClick={() => setConfirmed((v) => !v)}
          >
            <CheckboxPrimitive.Root
              checked={confirmed}
              onCheckedChange={(v) => setConfirmed(!!v)}
              className={cn(
                "flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors mt-0.5",
                confirmed
                  ? "bg-primary border-primary"
                  : "bg-white border-border"
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <CheckboxPrimitive.Indicator>
                <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </CheckboxPrimitive.Indicator>
            </CheckboxPrimitive.Root>
            <p className="text-sm text-muted-foreground leading-relaxed">
              I confirm that the information provided is accurate and legally
              valid. I understand that Villeto will verify these details before
              payments can be processed.
            </p>
          </div>

          {/* Actions */}
          <div className="flex gap-3 mt-6">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="px-8"
              onClick={() => router.back()}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={!confirmed}
              loading={submitting}
              className="flex-1"
              onClick={handleSubmit}
            >
              Submit for Verification
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
            </>
          )}
          </div>
        </div>
      </div>

      {/* Success modal */}
      <Dialog open={showSuccess} onOpenChange={(o) => !o && handleSuccessClose()}>
        <DialogContent size="sm" showClose>
          <div className="flex flex-col items-center text-center py-4">
            {/* Animated checkmark with confetti decorations */}
            <div className="relative mb-5" aria-hidden="true">
              {/* Confetti dots */}
              {(
                [
                  { top: "10%", left: "5%", color: "bg-blue-500", size: "h-2 w-2" },
                  { top: "5%", right: "15%", color: "bg-orange-400", size: "h-1.5 w-1.5" },
                  { top: "25%", right: "0%", color: "bg-green-500", size: "h-2.5 w-2.5" },
                  { bottom: "15%", right: "5%", color: "bg-blue-400", size: "h-1.5 w-1.5" },
                  { bottom: "5%", left: "20%", color: "bg-primary", size: "h-2 w-2" },
                  { top: "40%", left: "0%", color: "bg-orange-500", size: "h-1.5 w-1.5" },
                ] as const
              ).map((dot, i) => (
                <div
                  key={i}
                  className={cn("absolute rounded-full", dot.color, dot.size)}
                  style={{
                    top: "top" in dot ? dot.top : undefined,
                    left: "left" in dot ? dot.left : undefined,
                    right: "right" in dot ? dot.right : undefined,
                    bottom: "bottom" in dot ? dot.bottom : undefined,
                  }}
                />
              ))}
              <div className="h-20 w-20 rounded-full bg-primary flex items-center justify-center">
                <CheckCircle2 className="h-10 w-10 text-white" aria-hidden="true" />
              </div>
            </div>

            <DialogTitle className="text-xl mb-2">Submitted Successfully</DialogTitle>
            <p className="text-sm text-muted-foreground mb-6">
              Your information has been sent for review and approval, you&apos;ll
              be notified of the result soon.
            </p>

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              loading={isNavigating}
              disabled={isNavigating}
              onClick={handleSuccessClose}
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
