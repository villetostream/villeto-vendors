import type { OrderLineItem } from '@/lib/types';
import { generateKey, type FormLineItem } from './invoice-form-model';

// The detail endpoint already subtracts invoice reservations (and excludes the
// invoice being edited when requested). Never subtract supplier invoices again.
export function buildInvoiceableLines(lines: OrderLineItem[]): FormLineItem[] {
  return lines.flatMap((line) => {
    const available = Math.max(0, Number(line.quantityInvoiceable ?? 0));
    if (!available) return [];
    const tax = line.quantity > 0 ? (line.taxAmount / line.quantity) * available : 0;
    return [{
      _key: generateKey(), purchaseOrderLineItemId: line.purchaseOrderLineItemId,
      name: line.name, description: line.description || '', quantity: available,
      unitPrice: line.unitPrice, taxAmount: Math.round(tax * 100) / 100,
      sku: line.sku || '', unitOfMeasure: line.unitOfMeasure || '',
      _maxInvoiceable: available,
    }];
  });
}
