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

## Remaining quantity correction validated

The quantity read discrepancy above has been corrected locally. A new invoice
form now shows two units remaining after three of five accepted units were billed.
Editing the one-unit invoice requests the same detail endpoint with optional
`excludeInvoiceId`, showing three units available while retaining its saved
quantity. No invoice was changed during this check.

Invoice mutations invalidate the company/PO detail cache and its edit variants,
without invalidating PO lists. A duplicate-line over-quantity submission was
rejected and displayed the server's specific two-unit availability message. The
portal handles the API client's normalized error contract, as well as Axios errors.

TypeScript, production Webpack build and six Node tests passed. Largest touched
file remains 493 lines. No new invoice, obligation, payment or recurring link was
created. Full endpoint/query/index and acceptance evidence is in backend
`docs/procurement/VENDOR_INVOICEABLE_QUANTITIES.md`: four queries for detail with
one or 100 PO lines, including relationship authorization, and one indexed grouped
invoice reservation query. No deployment or production acceptance is claimed.

## Integration with current development base

The PR is based on main 089677a, which is also the approved new portal dev
baseline. It preserves the newer delivery overview, payment terms, due-date and
legal-entity UI. The browser-side invoice-list fetch and repeated reservation
subtraction were removed from form initialization. Invoice number generation
retains its existing on-demand invoice read when the user requests it.

The oversized form and utilities were split by model, view, state, receipt
projection, exceptions, status and formatting. All changed code files remain below
500 lines. Ten focused Node tests, the existing security suite, TypeScript and
the production build pass. A separate comparison confirmed 22 utility export/
behavior parity cases against the base. Lint loads under the current base but
reports three inherited state-in-effect errors in the extracted form hook, plus
inherited warnings; lint is not claimed as passed.

Signed-in browser on the integrated portal branch: new invoice maximum 2,
NGN200; editing the one-unit invoice retains quantity 1 and loads maximum 3.
Delivery breakdown and payment-term/date controls remain present. No invoice
was saved or approved during this integration check.
