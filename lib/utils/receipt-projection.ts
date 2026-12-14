import type { Fulfillment, FulfillmentExceptionDetail } from "@/lib/types";
import { getUniqueLineReasons } from "./exceptions";


/**
 * Merges receipt exception details from GET /vendor-portal/fulfillment-exceptions/:deliveryReceiptId
 * (or embedded order receipts / receiptConfirmations) onto the order's fulfillments so the UI has full
 * receipt-level and line-level exception and resolution fields (including finalQuantityAccepted).
 */
export function enrichFulfillmentsWithReceipts(
  fulfillments: Fulfillment[],
  rawReceipts: FulfillmentExceptionDetail[]
): Fulfillment[] {
  if (!rawReceipts || rawReceipts.length === 0) {
    return fulfillments.map((f) => ({
      ...f,
      rejectionReason: f.rejectionReason || getUniqueLineReasons(f.lineItems) || undefined,
    }));
  }

  // Deduplicate receipts by deliveryReceiptId (prefer later entries or higher decisionVersion)
  const receiptMap = new Map<string, FulfillmentExceptionDetail>();
  for (const r of rawReceipts) {
    if (!r?.deliveryReceiptId) continue;
    const existing = receiptMap.get(r.deliveryReceiptId);
    if (
      !existing ||
      (r.decisionVersion ?? 0) >= (existing.decisionVersion ?? 0)
    ) {
      receiptMap.set(r.deliveryReceiptId, { ...existing, ...r });
    }
  }
  const receipts = Array.from(receiptMap.values());

  const matchedReceiptIds = new Set<string>();

  const enriched = fulfillments.map((f) => {
    const matchedReceipt = receipts.find(
      (r) =>
        (r.deliveryReceiptId && r.deliveryReceiptId === f.deliveryReceiptId) ||
        (r.fulfillmentId &&
          (r.fulfillmentId === f.vendorDeliveryNoticeId || r.fulfillmentId === f.fulfillmentId)) ||
        (r.fulfillmentReference &&
          (r.fulfillmentReference === f.fulfillmentReference ||
            r.fulfillmentReference === f.shipmentReference)) ||
        (r.receiptNumber && f.receiptNumber && r.receiptNumber === f.receiptNumber)
    );

    if (!matchedReceipt) {
      return {
        ...f,
        rejectionReason: f.rejectionReason || getUniqueLineReasons(f.lineItems) || undefined,
      };
    }
    matchedReceiptIds.add(matchedReceipt.deliveryReceiptId);

    const exceptionLinesCount = (matchedReceipt.lineItems || []).filter(
      (item) => (item.quantityRejected || 0) + (item.quantityMissing || 0) > 0
    ).length;
    const isSingleExceptionLine = exceptionLinesCount <= 1;

    const mergedLineItems = f.lineItems.map((li) => {
      const rLi = matchedReceipt.lineItems?.find(
        (item) =>
          (item.purchaseOrderLineItemId && item.purchaseOrderLineItemId === li.purchaseOrderLineItemId) ||
          (item.fulfillmentLineItemId &&
            (item.fulfillmentLineItemId === li.vendorDeliveryNoticeLineItemId ||
              item.fulfillmentLineItemId === li.fulfillmentLineItemId))
      );
      if (!rLi) return li;

      // Handle dispute acceptance resolution: if dispute was accepted, ensure accepted quantity reflects that.
      // NOTE: If no final decision has been rendered by the buyer yet (finalDecision == null),
      // finalQuantityAccepted MUST NOT fall back to quantityAccepted, otherwise the pending dispute/rejection
      // is prematurely treated as already resolved and closed.
      const resolvedAccepted =
        rLi.finalQuantityAccepted ??
        (matchedReceipt.finalDecision === "accept_vendor_dispute"
          ? (rLi.quantityOrdered ?? rLi.quantityReceived ?? rLi.quantityAccepted)
          : matchedReceipt.finalDecision === "uphold_buyer_finding"
          ? rLi.quantityAccepted
          : undefined);

      const resolvedRejected =
        rLi.finalQuantityRejected ??
        (matchedReceipt.finalDecision === "accept_vendor_dispute"
          ? 0
          : matchedReceipt.finalDecision === "uphold_buyer_finding"
          ? rLi.quantityRejected
          : undefined);

      const resolvedMissing =
        rLi.finalQuantityMissing ??
        (matchedReceipt.finalDecision === "accept_vendor_dispute"
          ? 0
          : matchedReceipt.finalDecision === "uphold_buyer_finding"
          ? rLi.quantityMissing
          : undefined);

      // Extract allocations from decisionHistory if rLi.dispositionAllocations is missing
      const historyAllocations = (() => {
        if (rLi.dispositionAllocations && rLi.dispositionAllocations.length > 0) {
          return rLi.dispositionAllocations;
        }
        if (!matchedReceipt.decisionHistory) return undefined;
        for (const dh of matchedReceipt.decisionHistory) {
          const decisions = (dh as any)?.lineDecisions;
          if (Array.isArray(decisions)) {
            const match = decisions.find(
              (ld: any) =>
                ld.deliveryReceiptLineItemId === rLi.deliveryReceiptLineItemId ||
                ld.purchaseOrderLineItemId === rLi.purchaseOrderLineItemId
            );
            if (match?.allocations && match.allocations.length > 0) {
              return match.allocations;
            }
          }
        }
        return undefined;
      })();

      // Extract recommendedDisposition from line item or decisionHistory
      const historyRecommendedDisposition = (() => {
        const directRec = rLi.companyRecommendedDisposition ?? rLi.recommendedDisposition;
        if (directRec) return directRec;
        if (!matchedReceipt.decisionHistory) return undefined;
        for (const dh of [...matchedReceipt.decisionHistory].reverse()) {
          if (dh.lineItems && Array.isArray(dh.lineItems)) {
            const match = dh.lineItems.find(
              (dhl: any) =>
                dhl.deliveryReceiptLineItemId === rLi.deliveryReceiptLineItemId ||
                dhl.purchaseOrderLineItemId === rLi.purchaseOrderLineItemId ||
                (dhl.name && dhl.name.trim().toLowerCase() === li.name?.trim().toLowerCase())
            );
            const matchRec = match?.companyRecommendedDisposition ?? match?.recommendedDisposition;
            if (matchRec) {
              return matchRec;
            }
          }
        }
        return undefined;
      })();

      // Only fall back to receipt-level disposition/status when there is a single exception line,
      // so acknowledging (backordering/forfeiting) some lines does not falsely mark remaining lines as resolved.
      const lineDisposition =
        rLi.vendorDisposition !== undefined
          ? rLi.vendorDisposition ?? (isSingleExceptionLine ? matchedReceipt.vendorDisposition : null)
          : li.vendorDisposition ?? (isSingleExceptionLine ? matchedReceipt.vendorDisposition : undefined);

      const lineResolutionStatus =
        rLi.resolutionStatus ??
        (matchedReceipt.resolutionStatus === "resolved_after_dispute"
          ? "resolved_after_dispute"
          : lineDisposition === "backorder"
          ? "backordered"
          : lineDisposition === "forfeit"
          ? "forfeited"
          : lineDisposition === "dispute"
          ? "under_company_review"
          : isSingleExceptionLine
          ? matchedReceipt.resolutionStatus
          : li.resolutionStatus);

      return {
        ...li,
        deliveryReceiptLineItemId:
          rLi.deliveryReceiptLineItemId ?? (rLi as any).id ?? li.deliveryReceiptLineItemId,
        quantityReceived: rLi.quantityReceived ?? li.quantityReceived,
        quantityAccepted: rLi.quantityAccepted ?? li.quantityAccepted,
        quantityRejected: rLi.quantityRejected ?? li.quantityRejected,
        quantityMissing: rLi.quantityMissing ?? li.quantityMissing,
        quantityAwaitingReceipt: 0,
        exceptionReason:
          rLi.exceptionReason ??
          (rLi as any).rejectionReason ??
          (rLi as any).notes ??
          li.exceptionReason,
        rejectionReason:
          rLi.exceptionReason ??
          (rLi as any).rejectionReason ??
          (rLi as any).notes ??
          li.rejectionReason,
        rejectionCategory:
          (rLi as any).rejectionCategory ??
          (rLi as any).category ??
          (li as any).rejectionCategory,
        finalQuantityAccepted: resolvedAccepted ?? rLi.finalQuantityAccepted ?? li.finalQuantityAccepted,
        finalQuantityRejected: resolvedRejected ?? rLi.finalQuantityRejected ?? li.finalQuantityRejected,
        finalQuantityMissing: resolvedMissing ?? rLi.finalQuantityMissing ?? li.finalQuantityMissing,
        resolutionStatus: lineResolutionStatus,
        vendorDisposition: lineDisposition,
        recommendedDisposition:
          historyRecommendedDisposition ??
          rLi.companyRecommendedDisposition ??
          rLi.recommendedDisposition ??
          li.companyRecommendedDisposition ??
          li.recommendedDisposition,
        companyRecommendedDisposition:
          historyRecommendedDisposition ??
          rLi.companyRecommendedDisposition ??
          rLi.recommendedDisposition ??
          li.companyRecommendedDisposition ??
          li.recommendedDisposition,
        dispositionAllocations: historyAllocations ?? rLi.dispositionAllocations ?? li.dispositionAllocations,
        expectedRedeliveryDate:
          rLi.expectedRedeliveryDate ??
          (lineDisposition === "backorder" ? matchedReceipt.expectedRedeliveryDate : undefined) ??
          li.expectedRedeliveryDate,
        vendorResponseReason:
          rLi.vendorResponseReason ??
          (isSingleExceptionLine ? matchedReceipt.vendorResponseReason : undefined) ??
          li.vendorResponseReason,
      };
    });

    const lineReasons = Array.from(
      new Set(
        (matchedReceipt.lineItems || [])
          .map((item) => item.exceptionReason?.trim())
          .filter(Boolean)
      )
    ).join(" · ");

    return {
      ...f,
      deliveryReceiptId: matchedReceipt.deliveryReceiptId || f.deliveryReceiptId,
      receiptNumber: matchedReceipt.receiptNumber || matchedReceipt.receiptReference || f.receiptNumber,
      confirmationOutcome: matchedReceipt.confirmationOutcome ?? f.confirmationOutcome,
      inspectionOutcome: (matchedReceipt.inspectionOutcome ?? f.inspectionOutcome) as any,
      resolutionStatus: matchedReceipt.resolutionStatus ?? f.resolutionStatus,
      vendorActionRequired: matchedReceipt.vendorActionRequired,
      companyActionRequired: matchedReceipt.companyActionRequired,
      vendorDisposition: matchedReceipt.vendorDisposition ?? f.vendorDisposition,
      expectedRedeliveryDate: matchedReceipt.expectedRedeliveryDate ?? f.expectedRedeliveryDate,
      vendorResponseReason: matchedReceipt.vendorResponseReason ?? f.vendorResponseReason,
      finalDecision: matchedReceipt.finalDecision ?? f.finalDecision,
      decisionVersion: matchedReceipt.decisionVersion ?? f.decisionVersion,
      decisionHistory: matchedReceipt.decisionHistory ?? f.decisionHistory,
      resolutionNote: matchedReceipt.resolutionNote ?? f.resolutionNote,
      resolvedAt: matchedReceipt.resolvedAt ?? f.resolvedAt,
      resolvedByName: matchedReceipt.resolvedByName ?? f.resolvedByName,
      evidence: matchedReceipt.evidence ?? f.evidence,
      vendorEvidence: matchedReceipt.vendorEvidence ?? f.vendorEvidence,
      rejectionReason:
        matchedReceipt.notes && lineReasons && !matchedReceipt.notes.includes(lineReasons) && !lineReasons.includes(matchedReceipt.notes)
          ? `${matchedReceipt.notes} · ${lineReasons}`
          : matchedReceipt.notes || lineReasons || f.rejectionReason,
      lineItems: mergedLineItems,
    };
  });

  // Append any receipt exceptions that did not match an existing fulfillment entry
  const unmatchedReceipts: Fulfillment[] = receipts
    .filter((r) => !matchedReceiptIds.has(r.deliveryReceiptId))
    .map((r) => {
      const lineReasons = Array.from(
        new Set(
          (r.lineItems || [])
            .map((item) => item.exceptionReason?.trim())
            .filter(Boolean)
        )
      ).join(" · ");

      return {
        vendorDeliveryNoticeId: r.fulfillmentId || r.deliveryReceiptId,
        fulfillmentId: r.fulfillmentId,
        deliveryReceiptId: r.deliveryReceiptId,
        receiptNumber: r.receiptNumber || r.receiptReference,
        shipmentReference: r.fulfillmentReference || r.receiptNumber,
        fulfillmentReference: r.fulfillmentReference,
        status: "submitted",
        shippedAt: r.receivedAt || new Date().toISOString(),
        readyAt: r.receivedAt,
        dispatchStatus: "dispatched",
        notes: r.notes,
        isPartial: false,
        confirmationOutcome: r.confirmationOutcome,
        inspectionOutcome: r.inspectionOutcome as any,
        resolutionStatus: r.resolutionStatus,
        vendorActionRequired: r.vendorActionRequired,
        companyActionRequired: r.companyActionRequired,
        vendorDisposition: r.vendorDisposition,
        expectedRedeliveryDate: r.expectedRedeliveryDate,
        vendorResponseReason: r.vendorResponseReason,
        finalDecision: r.finalDecision,
        decisionVersion: r.decisionVersion,
        decisionHistory: r.decisionHistory,
        resolutionNote: r.resolutionNote,
        resolvedAt: r.resolvedAt,
        resolvedByName: r.resolvedByName,
        evidence: r.evidence,
        vendorEvidence: r.vendorEvidence,
        rejectionReason: r.notes || lineReasons,
        lineItems: (r.lineItems || []).map((li) => ({
          vendorDeliveryNoticeLineItemId:
            li.fulfillmentLineItemId || li.deliveryReceiptLineItemId,
          deliveryReceiptLineItemId: li.deliveryReceiptLineItemId,
          fulfillmentLineItemId: li.fulfillmentLineItemId,
          purchaseOrderLineItemId: li.purchaseOrderLineItemId,
          name: li.name,
          quantityOrdered: li.quantityOrdered,
          quantityShipped:
            (li.quantityAccepted || 0) + (li.quantityRejected || 0) + (li.quantityMissing || 0) ||
            li.quantityReceived,
          quantityReady:
            (li.quantityAccepted || 0) + (li.quantityRejected || 0) + (li.quantityMissing || 0) ||
            li.quantityReceived,
          quantityReceived: li.quantityReceived,
          quantityAccepted: li.quantityAccepted,
          quantityRejected: li.quantityRejected,
          quantityMissing: li.quantityMissing,
          exceptionReason: li.exceptionReason,
          rejectionReason: li.exceptionReason || undefined,
          finalQuantityAccepted: li.finalQuantityAccepted,
          finalQuantityRejected: li.finalQuantityRejected,
          finalQuantityMissing: li.finalQuantityMissing,
          resolutionStatus: li.resolutionStatus,
          vendorDisposition: li.vendorDisposition,
          recommendedDisposition: (() => {
            const directRec = li.companyRecommendedDisposition ?? li.recommendedDisposition;
            if (directRec) return directRec;
            if (!r.decisionHistory) return undefined;
            for (const dh of [...r.decisionHistory].reverse()) {
              if (dh.lineItems && Array.isArray(dh.lineItems)) {
                const match = dh.lineItems.find(
                  (dhl: any) =>
                    dhl.deliveryReceiptLineItemId === li.deliveryReceiptLineItemId ||
                    dhl.purchaseOrderLineItemId === li.purchaseOrderLineItemId ||
                    (dhl.name && dhl.name.trim().toLowerCase() === li.name?.trim().toLowerCase())
                );
                const matchRec = match?.companyRecommendedDisposition ?? match?.recommendedDisposition;
                if (matchRec) {
                  return matchRec;
                }
              }
            }
            return undefined;
          })(),
          companyRecommendedDisposition: li.companyRecommendedDisposition ?? li.recommendedDisposition,
          dispositionAllocations: li.dispositionAllocations,
          expectedRedeliveryDate: li.expectedRedeliveryDate,
          vendorResponseReason: li.vendorResponseReason,
        })),
      };
    });

  return [...enriched, ...unmatchedReceipts];
}