"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, ChevronLeft, ChevronRight, MoreVertical, AlertCircle } from "lucide-react";
import { useDebounce } from "use-debounce";
import { useOrders } from "@/lib/hooks/useOrders";
import { useCompany } from "@/lib/hooks/useCompany";
import { OrderStatusBadge, DeliveryStatusBadge } from "@/components/ui/StatusBadge";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/Spinner";
import { ScrollableTabs } from "@/components/ui/ScrollableTabs";
import { formatCurrency, cn } from "@/lib/utils";
import { DeliveryOutcome, ExceptionResolutionStatus, OrderStatus } from "@/lib/types";

const STATUS_TABS: { label: string; value: OrderStatus | "all" }[] = [
  { label: "All Orders", value: "all" },
  { label: "Issued", value: "issued" },
  { label: "Acknowledged", value: "acknowledged" },
  { label: "Ready for delivery", value: "ready_for_delivery" },
  { label: "Partially delivered", value: "partially_delivered" },
  { label: "Partial (Exceptions)", value: "partially_delivered_with_exceptions" },
  { label: "Delivered", value: "delivered" },
  { label: "Delivered (Exceptions)", value: "delivered_with_exceptions" },
  { label: "Closed", value: "closed" },
  // Display label reads "Withdrawn" — filter value stays "cancelled",
  // the backend value, unchanged. See ORDER_STATUS_DISPLAY_LABEL.
  { label: "Withdrawn", value: "cancelled" },
];

const DELIVERY_OUTCOME_FILTER_OPTIONS: { label: string; value: DeliveryOutcome | "all" }[] = [
  { label: "All Delivery Outcomes", value: "all" },
  { label: "Not Delivered", value: "not_delivered" },
  { label: "Fully Delivered", value: "fully_delivered" },
  { label: "Full Delivery w/ Exceptions", value: "full_delivery_with_exceptions" },
  { label: "Partially Delivered", value: "partially_delivered" },
  { label: "Partial Delivery w/ Exceptions", value: "partial_delivery_with_exceptions" },
];

const RESOLUTION_FILTER_OPTIONS: { label: string; value: ExceptionResolutionStatus | "all" }[] = [
  { label: "All Resolution Statuses", value: "all" },
  { label: "Awaiting My Response", value: "awaiting_vendor_response" },
  { label: "Under Company Review", value: "under_company_review" },
  { label: "Backordered", value: "backordered" },
  { label: "Forfeited", value: "forfeited" },
  { label: "Resolved After Dispute", value: "resolved_after_dispute" },
  { label: "Acknowledged", value: "acknowledged" },
  { label: "Disputed", value: "disputed" },
  { label: "Corrective Action Pending", value: "corrective_action_pending" },
  { label: "Resolved", value: "resolved" },
  { label: "Not Required", value: "not_required" },
];

const ORDERS_COLUMNS = ["PO Number", "Line Items", "Currency", "Total Amount", "Status", "Action"];

const LIMIT_OPTIONS = [10, 20, 50];

const VALID_STATUS_VALUES = new Set<string>(STATUS_TABS.map((t) => t.value));

function OrdersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get("status");
  const initialStatus: OrderStatus | "all" =
    statusParam && VALID_STATUS_VALUES.has(statusParam)
      ? (statusParam as OrderStatus | "all")
      : "all";

  const { activeCompany } = useCompany();
  const [activeTab, setActiveTab] = useState<OrderStatus | "all">(initialStatus);
  const [deliveryOutcomeFilter, setDeliveryOutcomeFilter] = useState<DeliveryOutcome | "all">("all");
  const [resolutionFilter, setResolutionFilter] = useState<ExceptionResolutionStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch] = useDebounce(search, 400);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    if (statusParam && VALID_STATUS_VALUES.has(statusParam)) {
      setActiveTab(statusParam as OrderStatus | "all");
    }
  }, [statusParam]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, deliveryOutcomeFilter, resolutionFilter, debouncedSearch, limit]);

  const filters = {
    status: activeTab === "all" ? undefined : activeTab,
    deliveryOutcome: deliveryOutcomeFilter === "all" ? undefined : deliveryOutcomeFilter,
    resolutionStatus: resolutionFilter === "all" ? undefined : resolutionFilter,
    page,
    limit,
  };

  const { data, isLoading, isError, refetch, isFetching } = useOrders(filters);

  const orders = data ?? [];
  const meta = data?.meta;
  const hasNextPage = meta
    ? page < meta.totalPages
    : orders.length === limit;

  // Client-side search — the endpoint doesn't take a `search` param yet,
  // so this only filters what's already on the current page, not across
  // the whole result set. Flag with backend if full-text search is needed.
  const visibleOrders = debouncedSearch
    ? orders.filter((o) => o.poNumber.toLowerCase().includes(debouncedSearch.toLowerCase()))
    : orders;

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)] sm:h-[calc(100vh-6.75rem)] gap-4 overflow-hidden">
      <div className="shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-foreground">Orders</h1>
        </div>
        <p className="text-sm text-muted-foreground mt-0.5">
          Manage and track your purchase orders from{" "}
          <strong>{activeCompany?.companyName ?? "your company"}</strong>.
        </p>
      </div>

      <div className="flex-1 min-h-0 flex flex-col bg-white rounded-2xl border border-dashboard-border overflow-hidden">
        <div className="shrink-0 flex flex-col gap-3 px-5 pt-4 pb-3 border-b border-dashboard-border sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pb-0 bg-white">
          <ScrollableTabs
            tabs={STATUS_TABS}
            activeTab={activeTab}
            onChange={setActiveTab}
            ariaLabel="Order status filters"
          />
          <div className="flex items-center gap-2 shrink-0 pb-2 flex-wrap">
            <label htmlFor="delivery-outcome-filter" className="sr-only">
              Filter by delivery outcome
            </label>
            <select
              id="delivery-outcome-filter"
              value={deliveryOutcomeFilter}
              onChange={(e) =>
                setDeliveryOutcomeFilter(e.target.value as DeliveryOutcome | "all")
              }
              className="h-9 px-3 rounded-xl border border-border text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            >
              {DELIVERY_OUTCOME_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <label htmlFor="resolution-filter" className="sr-only">
              Filter by exception resolution status
            </label>
            <select
              id="resolution-filter"
              value={resolutionFilter}
              onChange={(e) =>
                setResolutionFilter(e.target.value as ExceptionResolutionStatus | "all")
              }
              className="h-9 px-3 rounded-xl border border-border text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
            >
              {RESOLUTION_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="relative flex-1 sm:flex-initial">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              <label htmlFor="order-search" className="sr-only">Search orders on this page</label>
              <input
                id="order-search"
                type="text"
                placeholder="Search this page..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 pl-8 pr-3 rounded-xl border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary w-full sm:w-48"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto">
          {isLoading ? (
            <TableSkeleton rows={limit} columns={ORDERS_COLUMNS.length} />
          ) : isError ? (
            <ErrorState message="Couldn't load orders. Please check your connection and try again." onRetry={() => refetch()} />
          ) : visibleOrders.length === 0 ? (
            <EmptyState
              title={
                debouncedSearch || activeTab !== "all" || deliveryOutcomeFilter !== "all" || resolutionFilter !== "all"
                  ? "No matching orders"
                  : "No orders yet"
              }
              description={
                debouncedSearch || activeTab !== "all" || deliveryOutcomeFilter !== "all" || resolutionFilter !== "all"
                  ? "Try adjusting your search or filter."
                  : "Orders assigned to you will appear here."
              }
            />
          ) : (
            <div className={cn("transition-opacity", isFetching && "opacity-60")}>
              <table className="w-full">
                <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_var(--color-dashboard-border,#e2e8f0)]">
                  <tr className="border-b border-dashboard-border">
                    {ORDERS_COLUMNS.map((col) => (
                      <th key={col} className="px-5 py-3 text-left text-xs font-medium text-muted-foreground whitespace-nowrap bg-white">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
              <tbody>
                {visibleOrders.map((order) => {
                  const hasOpenExceptions = (order.openExceptionCount ?? 0) > 0;
                  const needsVendorAction =
                    order.vendorResponseRequired === true ||
                    order.vendorActionRequired === true ||
                    order.resolutionStatus === "awaiting_vendor_response" ||
                    order.resolutionStatus === "awaiting_vendor_disposition";
                  const deliveryLabelStatus =
                    order.deliveryOutcome && order.deliveryOutcome !== "not_delivered"
                      ? order.deliveryOutcome
                      : order.deliveryState && order.deliveryState !== "not_started"
                      ? order.deliveryState
                      : null;
                  const isExceptionsResolved =
                    !hasOpenExceptions &&
                    order.vendorResponseRequired === false &&
                    !order.companyActionRequired &&
                    !needsVendorAction;

                  return (
                    <tr 
                      key={order.purchaseOrderId} 
                      onClick={() => router.push(`/orders/${order.purchaseOrderId}`)}
                      className="border-b border-dashboard-border/60 hover:bg-muted/30 transition-colors cursor-pointer"
                    >
                      <td className="px-5 py-3.5 text-sm font-semibold whitespace-nowrap">{order.poNumber}</td>
                      <td className="px-5 py-3.5 text-sm text-muted-foreground whitespace-nowrap">{order.lineItemCount}</td>
                      <td className="px-5 py-3.5 text-sm text-muted-foreground whitespace-nowrap">{order.currency}</td>
                      <td className="px-5 py-3.5 text-sm text-muted-foreground whitespace-nowrap">
                        {formatCurrency(order.totalAmount, order.currency)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          {deliveryLabelStatus && !["cancelled", "closed"].includes(order.status) ? (
                            <DeliveryStatusBadge
                              status={deliveryLabelStatus}
                              transportScope={order.fulfillmentTransportScope}
                              isResolved={isExceptionsResolved}
                            />
                          ) : (
                            <OrderStatusBadge
                              status={order.status}
                              isResolved={isExceptionsResolved}
                            />
                          )}
                          {needsVendorAction ? (
                            <span className="text-[11px] font-semibold text-red-600 inline-flex items-center gap-1">
                              <AlertCircle className="h-3 w-3 text-red-500 shrink-0" />
                              Action Required{hasOpenExceptions ? ` (${order.openExceptionCount})` : ""}
                            </span>
                          ) : order.companyActionRequired === true ? (
                            <span className="text-[11px] text-purple-700 font-medium">
                              Dispute under buyer review
                            </span>
                          ) : hasOpenExceptions ? (
                            <span className="text-[11px] font-semibold text-amber-700 inline-flex items-center gap-1">
                              <AlertCircle className="h-3 w-3 text-amber-600 shrink-0" />
                              {order.openExceptionCount} open exception{order.openExceptionCount === 1 ? "" : "s"}
                            </span>
                          ) : null}
                          {order.fulfillmentState === "backordered" && (
                            <span className="text-[11px] text-amber-700">
                              Contains backordered items
                            </span>
                          )}
                          {order.fulfillmentState === "cannot_fulfill" && (
                            <span className="text-[11px] text-red-700">
                              Contains items that have not been fulfilled
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <Link
                          href={`/orders/${order.purchaseOrderId}`}
                          aria-label={`View order ${order.poNumber}`}
                          className="p-1.5 rounded-lg hover:bg-muted inline-flex transition-colors"
                        >
                          <MoreVertical className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}
        </div>

        {!isLoading && !isError && orders.length > 0 && (
          <div className="shrink-0 flex flex-col gap-3 px-5 py-3.5 border-t border-dashboard-border bg-white sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>
                Page {meta?.currentPage ?? page}
                {meta?.totalPages ? ` of ${meta.totalPages}` : ""}
                {meta?.totalCount != null ? ` (${meta.totalCount} total)` : ""}
              </span>
              <label htmlFor="orders-per-page" className="sr-only">Results per page</label>
              <select
                id="orders-per-page"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="h-7 px-2 rounded-lg border border-border text-xs focus:outline-none"
              >
                {LIMIT_OPTIONS.map((n) => (
                  <option key={n} value={n}>{n} / page</option>
                ))}
              </select>
            </div>
            <nav className="flex items-center gap-1" aria-label="Pagination">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                aria-label="Previous page"
                className="px-3 py-1.5 text-sm rounded-lg border border-border disabled:opacity-40 hover:bg-muted transition-colors flex items-center gap-1"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={!hasNextPage}
                aria-label="Next page"
                className="px-3 py-1.5 text-sm rounded-lg border border-border disabled:opacity-40 hover:bg-muted transition-colors flex items-center gap-1"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </nav>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<TableSkeleton rows={6} columns={ORDERS_COLUMNS.length} />}>
      <OrdersPageContent />
    </Suspense>
  );
}
