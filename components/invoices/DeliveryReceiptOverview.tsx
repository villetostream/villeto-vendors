"use client";
import { useState } from "react";
import Link from "next/link";
import { Package, Truck, Monitor, Wrench, ClipboardCheck, ChevronDown, ChevronRight, AlertCircle } from "lucide-react";
import { formatDateTime, cn } from "@/lib/utils";
import { OrderLineItem, Fulfillment, FulfillmentLineItem } from "@/lib/types";


// ── Delivery & Receipt Overview ──────────────────────────────────────
// Shows vendors only the buyer-confirmed deliveries included in this invoice
// (collapsed by default to avoid scroll fatigue), and notes any unconfirmed
// or awaiting-dispatch shipments separately without cluttering the invoice.

export function DeliveryReceiptOverview({
  purchaseOrderId,
  lineItems,
  fulfillments,
  alreadyInvoicedByLine,
}: {
  purchaseOrderId: string;
  lineItems: OrderLineItem[];
  fulfillments: Fulfillment[];
  alreadyInvoicedByLine: Record<string, number>;
}) {
  const [expanded, setExpanded] = useState(false);

  if (fulfillments.length === 0) return null;

  const methodLabel: Record<string, string> = {
    carrier: "Carrier",
    vendor_truck: "Vendor Truck",
    digital: "Digital",
    service: "Service",
  };

  const MethodIcon = ({ method }: { method: string }) => {
    if (method === "digital") return <Monitor className="h-3.5 w-3.5" />;
    if (method === "service") return <Wrench className="h-3.5 w-3.5" />;
    if (["carrier", "vendor_truck"].includes(method)) return <Truck className="h-3.5 w-3.5" />;
    return <Package className="h-3.5 w-3.5" />;
  };

  // Classify each fulfillment with its original 1-based shipment number
  const indexedFulfillments = fulfillments
    .map((f, idx) => {
      const method = f.fulfillmentMethod || "unknown";
      const isPhysical = ["carrier", "vendor_truck"].includes(method);
      const isAwaitingDispatch = isPhysical && f.dispatchStatus !== "dispatched";

      const isResolvedDispute = f.resolutionStatus === "resolved_after_dispute";
      const confirmedUnits = f.lineItems.reduce((sum, li) => {
        const lineResolved =
          li.resolutionStatus === "resolved_after_dispute" || isResolvedDispute;
        const accepted =
          li.finalQuantityAccepted ??
          (lineResolved && (li.quantityAccepted === 0 || li.quantityAccepted == null)
            ? li.quantityReady || li.quantityShipped || 0
            : li.quantityAccepted ?? li.quantityReceived ?? 0);
        return sum + accepted;
      }, 0);

      const shippedUnits = f.lineItems.reduce(
        (sum, li) => sum + (li.quantityReady ?? li.quantityShipped ?? 0),
        0
      );

      const isConfirmed =
        f.status !== "cancelled" &&
        !isAwaitingDispatch &&
        (confirmedUnits > 0 ||
          f.confirmationOutcome === "confirmed" ||
          f.confirmationOutcome === "confirmed_with_exceptions" ||
          f.inspectionOutcome === "accepted" ||
          f.inspectionOutcome === "accepted_with_exceptions" ||
          isResolvedDispute);

      return {
        fulfillment: f,
        shipmentNumber: idx + 1,
        method,
        isPhysical,
        isAwaitingDispatch,
        confirmedUnits,
        shippedUnits,
        isConfirmed,
      };
    })
    .filter((entry) => entry.fulfillment.status !== "cancelled");

  const confirmedShipments = indexedFulfillments.filter((e) => e.isConfirmed);
  const unconfirmedShipments = indexedFulfillments.filter((e) => !e.isConfirmed);
  const awaitingDispatchList = unconfirmedShipments.filter((e) => e.isAwaitingDispatch);
  const awaitingReceiptList = unconfirmedShipments.filter((e) => !e.isAwaitingDispatch);

  const totalConfirmedAcrossShipments = lineItems.reduce((sum, item) => {
    const fulfillmentConfirmed = fulfillments.reduce((s, f) => {
      const match = f.lineItems.find(
        (li) => li.purchaseOrderLineItemId === item.purchaseOrderLineItemId
      );
      return s + (match?.finalQuantityAccepted ?? match?.quantityAccepted ?? 0);
    }, 0);
    return sum + Math.max(item.quantityAccepted ?? item.quantityReceived ?? 0, fulfillmentConfirmed);
  }, 0);

  return (
    <div className="bg-white rounded-2xl border border-dashboard-border overflow-hidden">
      {/* Collapsible Summary Header */}
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full px-6 py-4 flex items-center justify-between gap-4 hover:bg-muted/20 transition-colors text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <ClipboardCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-foreground">
                Buyer-Confirmed Delivery Breakdown
              </h2>
              <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                {confirmedShipments.length} confirmed shipment{confirmedShipments.length === 1 ? "" : "s"} · {totalConfirmedAcrossShipments} units
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Only deliveries inspected and confirmed by the buyer are included in this invoice.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-primary shrink-0">
          <span>{expanded ? "Hide details" : "View details"}</span>
          {expanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </div>
      </button>

      {/* Footnote for any shipments awaiting dispatch or awaiting buyer confirmation (hidden from main invoice list) */}
      {unconfirmedShipments.length > 0 && (
        <div className="px-6 py-3 bg-amber-50/70 border-t border-amber-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start sm:items-center gap-2 text-amber-900">
            <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              {awaitingDispatchList.length > 0 && (
                <>
                  <strong>
                    Shipment {awaitingDispatchList.map((s) => `#${s.shipmentNumber}`).join(", ")} (
                    {awaitingDispatchList.reduce((s, x) => s + x.shippedUnits, 0)} units)
                  </strong>{" "}
                  has not been dispatched yet and is excluded from this invoice.{" "}
                </>
              )}
              {awaitingReceiptList.length > 0 && (
                <>
                  <strong>
                    Shipment {awaitingReceiptList.map((s) => `#${s.shipmentNumber}`).join(", ")} (
                    {awaitingReceiptList.reduce((s, x) => s + x.shippedUnits, 0)} units)
                  </strong>{" "}
                  is awaiting buyer receipt confirmation and will become invoiceable once confirmed.
                </>
              )}
            </span>
          </div>
          {awaitingDispatchList.length > 0 && (
            <Link
              href={`/orders/${purchaseOrderId}`}
              className="text-xs font-semibold text-amber-800 underline hover:text-amber-950 shrink-0"
            >
              Go to order to dispatch &rarr;
            </Link>
          )}
        </div>
      )}

      {expanded && (
        <>
          {/* Per-confirmed-fulfillment breakdown */}
          {confirmedShipments.length > 0 && (
            <div className="divide-y divide-border/60 border-t border-border">
              {confirmedShipments.map(({ fulfillment, shipmentNumber, method }) => (
                <div key={fulfillment.vendorDeliveryNoticeId} className="px-6 py-4">
                  <div className="flex items-center gap-2.5 mb-3">
                    <div className="h-7 w-7 rounded-full bg-muted/50 flex items-center justify-center text-muted-foreground">
                      <MethodIcon method={method} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">
                        Shipment #{shipmentNumber}
                        <span className="text-muted-foreground font-normal ml-1.5">
                          · {methodLabel[method] || method} ·{" "}
                          {fulfillment.declaration === "partial" ? "Partial" : "Full"}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {fulfillment.readyAt ? formatDateTime(fulfillment.readyAt) : "—"}
                      </p>
                    </div>
                    {fulfillment.resolutionStatus === "resolved_after_dispute" ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-medium border bg-emerald-50 text-emerald-700 border-emerald-200">
                        Received (Dispute Resolved)
                      </span>
                    ) : fulfillment.confirmationOutcome === "confirmed_with_exceptions" ||
                      fulfillment.inspectionOutcome === "accepted_with_exceptions" ? (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-medium border bg-teal-50 text-teal-800 border-teal-200">
                        Partially Received
                      </span>
                    ) : (
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-medium border bg-green-50 text-green-700 border-green-200">
                        Received
                      </span>
                    )}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border/40">
                          <th className="py-2 text-left text-xs font-medium text-muted-foreground">Item</th>
                          <th className="py-2 text-left text-xs font-medium text-muted-foreground">Shipped</th>
                          <th className="py-2 text-left text-xs font-medium text-muted-foreground">Buyer Confirmed</th>
                          <th className="py-2 text-left text-xs font-medium text-muted-foreground">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fulfillment.lineItems.map((li: FulfillmentLineItem) => {
                          const isLineResolvedDispute =
                            li.resolutionStatus === "resolved_after_dispute" ||
                            fulfillment.resolutionStatus === "resolved_after_dispute";
                          const received =
                            li.finalQuantityAccepted ??
                            (isLineResolvedDispute &&
                            (li.quantityAccepted === 0 || li.quantityAccepted == null)
                              ? li.quantityReady || 0
                              : li.quantityAccepted ?? li.quantityReceived ?? 0);
                          const ready = li.quantityReady || li.quantityShipped || 0;

                          return (
                            <tr key={li.vendorDeliveryNoticeLineItemId} className="border-b border-border/20">
                              <td className="py-2 font-medium">{li.name}</td>
                              <td className="py-2">{ready}</td>
                              <td className="py-2">
                                <span
                                  className={cn(
                                    "font-medium",
                                    received > 0 ? "text-green-700" : "text-muted-foreground"
                                  )}
                                >
                                  {received}
                                </span>
                              </td>
                              <td className="py-2">
                                {received >= ready && ready > 0 ? (
                                  <span className="text-xs text-green-700 bg-green-50 border border-green-200 px-1.5 py-0.5 rounded-md font-medium">
                                    Confirmed
                                  </span>
                                ) : received > 0 ? (
                                  <span className="text-xs text-teal-700 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded-md font-medium">
                                    Partially Confirmed ({received}/{ready})
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Aggregate invoiceable summary per line item */}
          <div className="border-t border-border bg-muted/20 px-6 py-4">
            <p className="text-xs font-semibold text-muted-foreground mb-3 uppercase tracking-wider">
              Invoiceable Quantity Reconciliation
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border/60">
                    <th className="py-2 text-left text-xs font-medium text-muted-foreground">Item</th>
                    <th className="py-2 text-left text-xs font-medium text-muted-foreground">Buyer Confirmed</th>
                    <th className="py-2 text-left text-xs font-medium text-muted-foreground">Already Invoiced</th>
                    <th className="py-2 text-left text-xs font-medium text-muted-foreground">Available to Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {lineItems.map((item) => {
                    const fulfillmentConfirmed = fulfillments.reduce((sum, f) => {
                      const match = f.lineItems.find(
                        (li) => li.purchaseOrderLineItemId === item.purchaseOrderLineItemId
                      );
                      return sum + (match?.finalQuantityAccepted ?? match?.quantityAccepted ?? 0);
                    }, 0);
                    const confirmed = Math.max(
                      item.quantityAccepted ?? item.quantityReceived ?? 0,
                      fulfillmentConfirmed
                    );
                    const invoiced = alreadyInvoicedByLine[item.purchaseOrderLineItemId] || 0;
                    const available = Math.max(0, confirmed - invoiced);

                    if (confirmed === 0 && invoiced === 0) return null;

                    return (
                      <tr key={item.purchaseOrderLineItemId} className="border-b border-border/20">
                        <td className="py-2 font-medium">{item.name}</td>
                        <td className="py-2">
                          <span className="text-green-700 font-medium">{confirmed}</span>
                        </td>
                        <td className="py-2">
                          <span className="text-muted-foreground">{invoiced}</span>
                        </td>
                        <td className="py-2">
                          <span
                            className={cn(
                              "font-semibold",
                              available > 0 ? "text-primary" : "text-muted-foreground"
                            )}
                          >
                            {available}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}