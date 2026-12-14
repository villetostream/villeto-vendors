import type { InvoiceLineItemInput, Order, Fulfillment } from "@/lib/types";
import { format } from "date-fns";


/**
 * Line item fields shown to a vendor. Deliberately excludes
 * categoryId, departmentId, the accounting-integration refs,
 * vendorSelectionMode, catalogVendorId, lockedVendorId, and
 * preferredVendorId from the raw backend schema — those are buyer-side
 * procurement/accounting concerns, not something a vendor fills in. See
 * lib/api/invoices.ts and InvoiceLineItemInput for the same note.
 */
export interface FormLineItem extends InvoiceLineItemInput {
  _key: string;
  /** Max quantity the vendor is allowed to invoice for this line (buyer-confirmed minus already-invoiced) */
  _maxInvoiceable: number;
}


export function generateKey() {
  return Math.random().toString(36).slice(2, 9);
}


export function emptyLineItem(): FormLineItem {
  return { _key: generateKey(), purchaseOrderLineItemId: "", name: "", description: "", quantity: 1, unitPrice: 0, taxAmount: 0, sku: "", unitOfMeasure: "", _maxInvoiceable: 0 };
}


export function todayISODate() {
  return new Date().toISOString().slice(0, 10);
}


export function normalizeDateString(dateStr?: string | null): string | null {
  if (!dateStr || !dateStr.trim()) return null;
  const match = dateStr.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match) return match[1];
  try {
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return format(d, "yyyy-MM-dd");
    }
  } catch {
    // ignore
  }
  return null;
}


export function parseLocalDate(dateStr?: string | null): Date | undefined {
  if (!dateStr) return undefined;
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const day = parseInt(match[3], 10);
    return new Date(year, month, day);
  }
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? undefined : d;
}


/**
 * Automatically derives the most accurate delivery date for an invoice from the purchase order:
 * 1. Explicit order deliveredAt or deliveryDate
 * 2. Buyer receipt confirmation received date (when goods were actually confirmed)
 * 3. Latest fulfillment shipment / dispatch / expected delivery date
 * 4. Per-line delivery date agreed during order acknowledgment
 * 5. Fallback confirmation or shipment date
 * 6. Defaults to today's date if no historical dates are available
 */
export function extractDeliveryDateFromOrder(
  po?: Order | null,
  fulfillmentsList?: Fulfillment[]
): string {
  if (!po) return todayISODate();

  // 1. Order-level actual delivered timestamp or target delivery date
  const explicit =
    normalizeDateString(po.deliveredAt) || normalizeDateString(po.deliveryDate);
  if (explicit) return explicit;

  // 2. Receipt confirmation received date (when buyer actually received/accepted the delivery)
  const receipts = (
    po.receiptConfirmations ||
    po.receipts ||
    po.deliveryReceipts ||
    []
  );
  if (receipts.length > 0) {
    const latestReceipt = [...receipts].reverse().find(
      (r) => r.receivedAt || (r as any).confirmedAt || (r as any).createdAt
    );
    const receiptDate = normalizeDateString(
      latestReceipt?.receivedAt ||
        (latestReceipt as any)?.confirmedAt ||
        (latestReceipt as any)?.createdAt
    );
    if (receiptDate) return receiptDate;
  }

  // 3. Latest fulfillment shipment / dispatch / expected date
  const fulfillments =
    fulfillmentsList && fulfillmentsList.length > 0
      ? fulfillmentsList
      : po.fulfillments || po.deliveryNotices || [];
  if (fulfillments.length > 0) {
    const latestFulfillment = [...fulfillments].reverse().find(
      (f) =>
        f.readyAt ||
        f.dispatchedAt ||
        f.shippedAt ||
        f.expectedDeliveryDate
    );
    const fDate = normalizeDateString(
      latestFulfillment?.readyAt ||
        latestFulfillment?.dispatchedAt ||
        latestFulfillment?.shippedAt ||
        latestFulfillment?.expectedDeliveryDate
    );
    if (fDate) return fDate;
  }

  // 4. Per-line delivery dates
  if (po.lineItems && po.lineItems.length > 0) {
    const lineWithDate = po.lineItems.find((li) => li.deliveryDate);
    const lineDate = normalizeDateString(lineWithDate?.deliveryDate);
    if (lineDate) return lineDate;
  }

  // 5. Fallback confirmation date or shipment date
  const fallback =
    normalizeDateString(po.confirmationDate) ||
    normalizeDateString(po.shipmentDate);
  if (fallback) return fallback;

  // 6. Default to today
  return todayISODate();
}