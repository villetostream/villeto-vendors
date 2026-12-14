# Supplier portal validation — 14 December 2026

Supplier portal on localhost:3003, buyer on localhost:3006, updated local API on
port 3010, existing `villeto_test` schema. Signed-in Acme Engineering submitted two
real structured invoices through the portal. Synthetic PO/receipt prerequisites
were isolated from existing orders; no invoice was seeded for this pass.

Both invoices stayed in Standard Bills awaiting approval. The normal scheduled
processor left unverified supplier input unlinked, rejected a partial service
period, linked NGN100 only after Finance verified the complete reference/period,
and left the NGN200 amount exception unlinked. Duplicate submission retained two
canonical invoices and one link event. No obligations or payments were created.
The synthetic recurring agreement was ended after validation.

## Portal corrections

- New invoice currency inherits from the selected PO detail already being read.
  Editing an existing invoice retains its saved currency. No new endpoint/query.
- Parse invoice/delivery calendar dates locally and use local today as the default.
- Format date-only API fields without shifting back one day in western timezones;
  timestamps continue to display in the user's timezone.

Validation: browser currency/date controls and invoice lists, TypeScript,
production Webpack build, and `node --test tests/date-format.test.mjs` (Node24,
three timezone cases) passed. Changed files have 493, 246 and 38 physical lines.
The existing ESLint configuration fails to load with a circular FlatCompat/Next
config error; lint is not reported as passing. No deployment or push.

## Remaining issue

Selected PO detail advertises all accepted units as `quantityInvoiceable` instead
of subtracting submitted invoices. Five accepted units with three already billed
still displayed five after a fresh load. The submission command rejected a new
quantity-three invoice (only two remained), and no extra invoice persisted.
The portal displays only a generic failure. This read-contract/error-feedback
issue needs a separate correction; do not fix it by fetching invoice lists per PO
or weakening the command guard.

The backend companion report is
`docs/bill-pay/RECURRING_SUPPLIER_PORTAL_VALIDATION.md` on
`feature/recurring-bill-v1`; it records IDs, prerequisites, matching evidence,
preservation assertions and the remaining issue. This pass used structured
submission with no attachment: upload/scanning was not tested.
