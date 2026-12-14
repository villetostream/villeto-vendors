import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './invoice-form-model') return { url: new URL('../components/invoices/invoice-form-model.ts', import.meta.url).href, shortCircuit: true };
  return next(specifier, context);
} });
const { buildInvoiceableLines } = await import('../components/invoices/invoice-line-availability.ts');
const line = { purchaseOrderLineItemId:'line',name:'Test item',quantity:10,quantityAccepted:5,unitPrice:100,taxAmount:20,quantityInvoiceable:2 };
test('five accepted and three reserved units leave two, without a second deduction', () => {
  const [result] = buildInvoiceableLines([line]);
  assert.equal(result.quantity,2);
  assert.equal(result._maxInvoiceable,2);
  assert.equal(result.taxAmount,4);
});
test('edit context uses its server maximum without adding the old invoice twice', () => {
  assert.equal(buildInvoiceableLines([{...line,quantityInvoiceable:3}])[0]._maxInvoiceable,3);
});
test('fully reserved or unavailable lines cannot fall back to received quantity', () => {
  for (const quantityInvoiceable of [0,-1,undefined]) assert.deepEqual(buildInvoiceableLines([{...line,quantityInvoiceable}]),[]);
});
test('fractional availability retains quantity and scales tax', () => {
  const [result] = buildInvoiceableLines([{...line,quantityInvoiceable:1.25}]);
  assert.equal(result.quantity,1.25);
  assert.equal(result.taxAmount,2.5);
});
