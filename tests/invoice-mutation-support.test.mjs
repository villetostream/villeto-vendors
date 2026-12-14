import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient } from '@tanstack/react-query';
import { invoiceErrorMessage, refreshInvoiceOrder } from '../lib/hooks/invoice-mutation-support.ts';

test('invoice mutations invalidate only the owning company and selected PO detail variants', async () => {
  const client = new QueryClient();
  const base = ['vendor-portal', 'orders', 'company-a', 'detail', 'po-1'];
  const keys = [base, [...base, { excludeInvoiceId: 'invoice-1' }],
    ['vendor-portal', 'orders', 'company-a', 'detail', 'po-2'],
    ['vendor-portal', 'orders', 'company-b', 'detail', 'po-1'],
    ['vendor-portal', 'orders', 'company-a', 'list', {}]];
  for (const key of keys) client.setQueryData(key, {});
  await refreshInvoiceOrder(client, 'company-a', 'po-1');
  assert.deepEqual(keys.map(key => client.getQueryState(key).isInvalidated), [true, true, false, false, false]);
  client.clear();
});

test('unknown PO invalidates company details without invalidating lists or other companies', async () => {
  const client = new QueryClient();
  const keys = [['vendor-portal', 'orders', 'company-a', 'detail', 'po-1'],
    ['vendor-portal', 'orders', 'company-b', 'detail', 'po-1'],
    ['vendor-portal', 'orders', 'company-a', 'list', {}]];
  for (const key of keys) client.setQueryData(key, {});
  await refreshInvoiceOrder(client, 'company-a');
  assert.deepEqual(keys.map(key => client.getQueryState(key).isInvalidated), [true, false, false]);
  client.clear();
});

test('shows actionable validation messages and keeps server failures generic', () => {
  assert.equal(invoiceErrorMessage({ status: 400, message: 'Only 2 units remain' }, 'Failed'), 'Only 2 units remain');
  assert.equal(invoiceErrorMessage({ status: 500, message: 'internal SQL details' }, 'Failed'), 'Failed');
  const response = (status, message) => ({ isAxiosError: true, response: { status, data: { message } } });
  assert.equal(invoiceErrorMessage(response(400, 'Only 2 units remain'), 'Failed'), 'Only 2 units remain');
  assert.equal(invoiceErrorMessage(response(422, ['Invalid quantity', 'Invalid line']), 'Failed'), 'Invalid quantity; Invalid line');
  assert.equal(invoiceErrorMessage(response(500, 'internal SQL details'), 'Failed'), 'Failed');
  assert.equal(invoiceErrorMessage(response(400, { unexpected: true }), 'Failed'), 'Failed');
  assert.equal(invoiceErrorMessage(new Error('network error'), 'Failed'), 'Failed');
});
