"use client";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, CheckCircle2, Info, CalendarClock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { FormField } from "@/components/ui/Label";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/Select";
import { Dialog, DialogContent } from "@/components/ui/Modal";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/Spinner";
import { DatePicker } from "@/components/ui/DatePicker";
import { Order } from "@/lib/types";
import { format, isBefore, startOfDay } from "date-fns";
import { parseLocalDate } from "./invoice-form-model";
import { DeliveryReceiptOverview } from "./DeliveryReceiptOverview";
import { useInvoiceForm, type InvoiceFormProps } from "./use-invoice-form";
export function InvoiceForm({mode,invoiceId}:InvoiceFormProps){
  const { router, isEditing, selectedPOId, setSelectedPOId, invoiceNumber, setInvoiceNumber, invoiceDate, setInvoiceDate, dueDate, setDueDate, deliveryDate, currency, notes, setNotes, items, showSuccess, setPrefilledPOId, orders, ordersError, selectedOrderDetails, fulfillments, companyPaymentTerm, isVendorSelectsDueDate, isLoadingExisting, alreadyInvoicedByLine, subtotal, taxTotal, total, totalBilledUnits, invoiceNumberInputRef, invoiceNumberTouched, setInvoiceNumberTouched, isChangingPO, setIsChangingPO, handleGenerateInvoiceNumber, isPending, handleSubmit, updateItem, handleSuccessClose } = useInvoiceForm({mode,invoiceId});
  if (isEditing && isLoadingExisting) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  const hasInvoiceableItems = items.length > 0;
  const missingInvoiceNumber = !invoiceNumber.trim();

  return (
    <>
      <div className="space-y-5">
        <div className="sticky top-0 z-20 bg-dashboard-bg/95 backdrop-blur-sm -mx-4 px-4 sm:-mx-6 sm:px-6 -mt-4 pt-4 sm:-mt-6 sm:pt-6 pb-4 border-b border-border mb-2">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => router.back()} aria-label="Go back" className="p-1.5 rounded-xl hover:bg-muted transition-colors shrink-0">
                <ArrowLeft className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </button>
              <div>
                <h1 className="text-xl font-bold">{isEditing ? "Edit Invoice" : "Create New Invoice"}</h1>
                <p className="text-xs text-muted-foreground mt-0.5">Submit an invoice against buyer-confirmed deliveries</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
          <div className="space-y-4">
            {/* ── Step 1: Invoice Details ── */}
            <div className="bg-white rounded-2xl border border-dashboard-border p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">1. Invoice Details</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Enter your invoice reference number and verify your billing dates.
                  </p>
                </div>
                {companyPaymentTerm && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200 self-start sm:self-auto">
                    <CalendarClock className="h-3.5 w-3.5 text-slate-500" />
                    <span>Terms: {companyPaymentTerm.name}</span>
                    {isVendorSelectsDueDate ? (
                      <span className="text-teal-700 font-semibold bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200 text-[10px]">
                        Due Date Required
                      </span>
                    ) : companyPaymentTerm.days > 0 ? (
                      <span className="text-muted-foreground text-[11px]">({companyPaymentTerm.days} days)</span>
                    ) : (
                      <span className="text-muted-foreground text-[11px]">(Due on receipt)</span>
                    )}
                  </div>
                )}
              </div>

              {/* Clean Purchase Order Summary Strip (when PO is selected) */}
              {selectedPOId && selectedOrderDetails && !isChangingPO ? (
                <div className="p-3.5 rounded-xl bg-muted/30 border border-border flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Purchase Order: </span>
                      <span className="font-bold text-foreground">{selectedOrderDetails.poNumber}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Currency: </span>
                      <span className="font-semibold text-foreground">{currency}</span>
                    </div>
                    {deliveryDate && (
                      <div>
                        <span className="text-muted-foreground">Confirmed Delivery Date: </span>
                        <span className="font-semibold text-foreground">{formatDate(deliveryDate)}</span>
                      </div>
                    )}
                  </div>
                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => setIsChangingPO(true)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Change PO
                    </button>
                  )}
                </div>
              ) : (
                <FormField label="Purchase Order">
                  <Select
                    value={selectedPOId}
                    onValueChange={(val) => {
                      setSelectedPOId(val);
                      setPrefilledPOId("");
                      setIsChangingPO(false);
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select a purchase order" />
                    </SelectTrigger>
                    <SelectContent>
                      {orders.length === 0 ? (
                        <div className="px-3 py-2 text-sm text-muted-foreground">
                          {ordersError ? "Couldn't load orders." : "No orders available."}
                        </div>
                      ) : (
                        orders.map((o) => (
                          <SelectItem key={o.purchaseOrderId} value={o.purchaseOrderId}>
                            {o.poNumber}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                </FormField>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground">
                      Supplier Invoice Number <span className="text-red-500">*</span>
                    </label>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={handleGenerateInvoiceNumber}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                      >
                        <Sparkles className="h-3 w-3" />
                        Auto-generate
                      </button>
                    )}
                  </div>
                  <Input
                    ref={invoiceNumberInputRef}
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => {
                      setInvoiceNumber(e.target.value);
                      if (e.target.value.trim()) setInvoiceNumberTouched(false);
                    }}
                    placeholder="e.g., INV-2026-001"
                    className={cn(
                      invoiceNumberTouched && missingInvoiceNumber
                        ? "border-red-500 ring-2 ring-red-500/15"
                        : ""
                    )}
                  />
                  {invoiceNumberTouched && missingInvoiceNumber ? (
                    <p className="text-[11px] text-red-600 font-medium">
                      Please enter your invoice number or click &ldquo;Auto-generate&rdquo;.
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted-foreground">
                      Your internal bill/invoice reference number.
                    </p>
                  )}
                </div>

                <FormField label="Invoice Date">
                  <div>
                    <DatePicker
                      date={parseLocalDate(invoiceDate)}
                      onSelect={(d) => setInvoiceDate(d ? format(d, "yyyy-MM-dd") : "")}
                    />
                    <p className="text-[11px] text-muted-foreground mt-1">
                      Defaults to today&apos;s date.
                    </p>
                  </div>
                </FormField>

                <FormField
                  label={
                    isVendorSelectsDueDate
                      ? "Payment Due Date *"
                      : "Payment Due Date"
                  }
                >
                  <div>
                    <DatePicker
                      date={parseLocalDate(dueDate)}
                      onSelect={(d) => {
                        if (!isVendorSelectsDueDate) return;
                        setDueDate(d ? format(d, "yyyy-MM-dd") : "");
                      }}
                      disabled={(d) => isBefore(startOfDay(d), startOfDay(new Date()))}
                      isDisabled={!isVendorSelectsDueDate}
                      error={
                        isVendorSelectsDueDate &&
                        (!dueDate ||
                          isBefore(
                            startOfDay(parseLocalDate(dueDate) || new Date()),
                            startOfDay(new Date())
                          ))
                      }
                    />
                    {isVendorSelectsDueDate ? (
                      <p className="text-[11px] text-teal-700 mt-1">
                        Select when payment is due.
                      </p>
                    ) : (
                      <p className="text-[11px] text-muted-foreground mt-1">
                        Calculated automatically from {companyPaymentTerm?.name || "agreed terms"}.
                      </p>
                    )}
                  </div>
                </FormField>
              </div>

              <div>
                <FormField label="Notes for Buyer (optional)">
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Optional payment instructions or remarks for the buyer’s finance team…"
                    rows={2}
                    className="w-full text-sm border border-border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary resize-none"
                  />
                </FormField>
              </div>
            </div>

            {/* ── Step 2: Invoice Items Table (Placed Directly Above Fold) ── */}
            <div className="bg-white rounded-2xl border border-dashboard-border overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-6 py-4 border-b border-border">
                <div>
                  <h2 className="text-base font-semibold">
                    2. Items You Are Billing For{" "}
                    <span className="text-muted-foreground font-normal ml-1">({items.length})</span>
                  </h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Quantities are pre-filled with buyer-confirmed units not yet invoiced. You can adjust quantities down if billing partially.
                  </p>
                </div>
              </div>

              {items.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-muted-foreground">
                  {selectedPOId
                    ? "No buyer-confirmed items are available to invoice for this purchase order yet."
                    : "Select a purchase order above to populate invoice items."}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border bg-muted/20">
                        <th className="px-6 py-3 text-left text-xs font-semibold text-muted-foreground">
                          Item
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          Quantity to Invoice
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          Unit Price
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          Tax
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold text-muted-foreground whitespace-nowrap">
                          Line Total
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {items.map((item) => {
                        const lineTotal =
                          item.quantity * item.unitPrice + (item.taxAmount ?? 0);
                        return (
                          <tr key={item._key} className="hover:bg-muted/10 transition-colors">
                            <td className="px-6 py-3.5">
                              <p className="text-sm font-semibold text-foreground">{item.name}</p>
                              {item.description && (
                                <p className="text-xs text-muted-foreground mt-0.5 max-w-md">
                                  {item.description}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center gap-2">
                                <label htmlFor={`item-qty-${item._key}`} className="sr-only">
                                  Invoice quantity for {item.name}
                                </label>
                                <input
                                  id={`item-qty-${item._key}`}
                                  type="number"
                                  value={item.quantity}
                                  onChange={(e) => {
                                    const val = parseInt(e.target.value) || 0;
                                    const clamped = Math.min(
                                      Math.max(0, val),
                                      item._maxInvoiceable || val
                                    );
                                    updateItem(item._key, "quantity", clamped);
                                    // Recalculate tax proportionally
                                    if (item._maxInvoiceable > 0) {
                                      const baseTaxPerUnit =
                                        (item.taxAmount ?? 0) / (item.quantity || 1);
                                      updateItem(
                                        item._key,
                                        "taxAmount",
                                        Math.round(baseTaxPerUnit * clamped * 100) / 100
                                      );
                                    }
                                  }}
                                  min={1}
                                  max={item._maxInvoiceable || undefined}
                                  className="w-20 h-9 text-sm font-semibold border border-border rounded-lg px-2 text-center bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                                />
                                {item._maxInvoiceable > 0 && (
                                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                                    of {item._maxInvoiceable} confirmed
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-right text-sm text-muted-foreground whitespace-nowrap">
                              {formatCurrency(item.unitPrice, currency)}
                            </td>
                            <td className="px-4 py-3.5 text-right text-sm text-muted-foreground whitespace-nowrap">
                              {formatCurrency(item.taxAmount ?? 0, currency)}
                            </td>
                            <td className="px-6 py-3.5 text-right text-sm font-bold text-foreground whitespace-nowrap">
                              {formatCurrency(lineTotal, currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* ── Collapsible Buyer-Confirmed Delivery Breakdown (create mode only) ── */}
            {mode === "create" && selectedOrderDetails && (
              <DeliveryReceiptOverview
                purchaseOrderId={selectedOrderDetails.purchaseOrderId}
                lineItems={selectedOrderDetails.lineItems}
                fulfillments={fulfillments}
                alreadyInvoicedByLine={alreadyInvoicedByLine}
              />
            )}
          </div>

          {/* ── Invoice Summary Sidebar ── */}
          <div className="bg-navy rounded-2xl p-5 text-navy-foreground lg:sticky lg:top-20 h-fit">
            <h3 className="text-base font-semibold mb-4">Invoice Summary</h3>
            <div className="space-y-2.5 mb-5">
              <div className="flex items-center justify-between text-xs text-white/60 pb-2 border-b border-white/10">
                <span>Total Confirmed Units Billed</span>
                <span className="font-semibold text-white">{totalBilledUnits} units</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/70">Subtotal</span>
                <span className="font-medium">{formatCurrency(subtotal, currency)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/70">Tax</span>
                <span className="font-medium">{formatCurrency(taxTotal, currency)}</span>
              </div>
              <div className="h-px bg-white/20 my-2" />
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-white/80">Total Amount</span>
                <span className="text-lg font-bold">{formatCurrency(total, currency)}</span>
              </div>
            </div>

            {missingInvoiceNumber && hasInvoiceableItems && (
              <div className="mb-3 px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-[11px] text-amber-200 flex items-center gap-2">
                <Info className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <span>Enter your Supplier Invoice Number in Step 1 to submit.</span>
              </div>
            )}

            <Button
              variant="primary"
              size="lg"
              className="w-full bg-primary hover:bg-primary/90"
              loading={isPending}
              disabled={!hasInvoiceableItems}
              onClick={handleSubmit}
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {isEditing ? "Update Invoice" : "Submit Invoice"}
            </Button>
            <p className="text-xs text-white/50 text-center mt-2.5">Secure Submission via Villeto</p>
          </div>
        </div>
      </div>

      {/* ── Success Dialog ── */}
      <Dialog open={showSuccess} onOpenChange={(o) => !o && handleSuccessClose()}>
        <DialogContent size="sm" showClose>
          <div className="flex flex-col items-center text-center py-4">
            <div className="relative mb-5" aria-hidden="true">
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

            <h2 className="text-xl font-bold mb-2">{isEditing ? "Updated Successfully" : "Submitted Successfully"}</h2>
            <p className="text-sm text-muted-foreground mb-6">
              Your invoice has been sent for review and approval, you&apos;ll be notified of the progress.
            </p>

            <Button variant="primary" size="lg" className="w-full" onClick={handleSuccessClose}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
