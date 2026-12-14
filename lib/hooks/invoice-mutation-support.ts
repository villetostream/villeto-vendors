import { isAxiosError } from 'axios';
import type { QueryClient } from '@tanstack/react-query';

export function refreshInvoiceOrder(
  client: QueryClient,
  companyId: string,
  purchaseOrderId?: string,
) {
  const prefix = ['vendor-portal', 'orders', companyId, 'detail'];
  if (purchaseOrderId) prefix.push(purchaseOrderId);
  // Includes normal detail and invoice-edit variants, never the PO list.
  return client.invalidateQueries({ queryKey: prefix });
}

export function invoiceErrorMessage(error: unknown, fallback: string) {
  const failure = isAxiosError<{ message?: unknown }>(error)
    ? { status: error.response?.status, message: error.response?.data?.message }
    : error && typeof error === 'object'
      ? error as { status?: unknown; message?: unknown }
      : {};
  if (![400, 409, 422].includes(typeof failure.status === 'number' ? failure.status : 0)) return fallback;
  const message = failure.message;
  if (typeof message === 'string' && message.trim()) return message;
  if (Array.isArray(message) && message.every((part) => typeof part === 'string')) {
    return message.join('; ') || fallback;
  }
  return fallback;
}
