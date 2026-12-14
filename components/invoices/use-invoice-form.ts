"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { getOrder, getOrders } from "@/lib/api/orders";
import { getInvoice, getInvoices } from "@/lib/api/invoices";
import { queryKeys, useCompanyStore } from "@/lib/stores/companyStore";
import { useCreateInvoice, useUpdateInvoice } from "@/lib/hooks/useInvoices";
import { useOrderFulfillmentExceptions, useOrderFulfillmentsReceipts } from "@/lib/hooks/useOrders";
import { enrichFulfillmentsWithReceipts } from "@/lib/utils";
import { InvoiceLineItemInput, CreateInvoicePayload } from "@/lib/types";
import { format, addDays, isBefore, startOfDay } from "date-fns";
import { useVendorPaymentTerms } from "@/lib/hooks/useVendorNetwork";
import { FormLineItem, generateKey, todayISODate, parseLocalDate, extractDeliveryDateFromOrder } from "./invoice-form-model";
export interface InvoiceFormProps {
  mode: "create" | "edit";
  invoiceId?: string;
}
export function useInvoiceForm({ mode, invoiceId }: InvoiceFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isEditing = mode === "edit" && !!invoiceId;
  const prefillPurchaseOrderId = searchParams.get("purchaseOrderId");

  const companyId = useCompanyStore((s) => s.activeCompanyId) ?? "";

  const [selectedPOId, setSelectedPOId] = useState(prefillPurchaseOrderId ?? "");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(todayISODate());
  const [dueDate, setDueDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<FormLineItem[]>([]);
  const [showSuccess, setShowSuccess] = useState(false);
  const [prefilledPOId, setPrefilledPOId] = useState("");

  // ── Payment Terms for active company ──
  const { data: paymentTermsData } = useVendorPaymentTerms(
    companyId ? { companyId } : {},
    undefined,
    { enabled: !!companyId }
  );

  // ── Queries ──

  const { data: orders = [], isError: ordersError } = useQuery({
    queryKey: queryKeys.orders(companyId, { limit: 100 }),
    queryFn: () => getOrders({ limit: 100 }),
    enabled: !!companyId,
  });

  const { data: selectedOrderDetails } = useQuery({
    queryKey: isEditing ? [...queryKeys.order(companyId, selectedPOId), { excludeInvoiceId: invoiceId }] : queryKeys.order(companyId, selectedPOId),
    queryFn: () => getOrder(selectedPOId, isEditing ? invoiceId : undefined),
    enabled: !!selectedPOId && !!companyId,
  });

  const { data: receiptExceptions } = useOrderFulfillmentExceptions(selectedPOId);

  // Prefer fulfillments & receipts from the dedicated split endpoint
  const { data: fulfillmentsReceiptsData } = useOrderFulfillmentsReceipts(selectedPOId);

  const rawFulfillments = useMemo(
    () =>
      fulfillmentsReceiptsData?.fulfillments ||
      fulfillmentsReceiptsData?.deliveryNotices ||
      selectedOrderDetails?.fulfillments ||
      selectedOrderDetails?.deliveryNotices ||
      [],
    [fulfillmentsReceiptsData, selectedOrderDetails]
  );

  const combinedReceipts = useMemo(
    () => [
      ...(fulfillmentsReceiptsData?.receipts || []),
      ...(selectedOrderDetails?.receiptConfirmations || []),
      ...(selectedOrderDetails?.receipts || []),
      ...(selectedOrderDetails?.deliveryReceipts || []),
      ...(receiptExceptions || []),
    ],
    [fulfillmentsReceiptsData, selectedOrderDetails, receiptExceptions]
  );

  const fulfillments = useMemo(
    () => enrichFulfillmentsWithReceipts(rawFulfillments, combinedReceipts),
    [rawFulfillments, combinedReceipts]
  );

  const paymentTerms = paymentTermsData?.data || [];
  const companyPaymentTerm = useMemo(() => {
    if (selectedOrderDetails?.paymentTerms) {
      return selectedOrderDetails.paymentTerms;
    }
    if (!companyId || paymentTerms.length === 0) return null;
    return (
      paymentTerms.find((t) => t.companyId === companyId && t.isCurrent) ||
      paymentTerms.find((t) => t.companyId === companyId) ||
      paymentTerms[0]
    );
  }, [selectedOrderDetails?.paymentTerms, paymentTerms, companyId]);

  const isVendorSelectsDueDate = useMemo(() => {
    if (!companyPaymentTerm) return false;
    const code = (companyPaymentTerm.code || "").toUpperCase();
    const name = (companyPaymentTerm.name || "").toLowerCase();
    return (
      code === "VENDOR_SELECTS_DUE_DATE" ||
      name.includes("selects invoice due date") ||
      name.includes("specify terms per invoice") ||
      name.includes("dynamic")
    );
  }, [companyPaymentTerm]);

  // For all other payment terms, automatically prefill due date and keep it in sync:
  // - Payment upon delivery / Due on receipt (0 days): matches deliveryDate if available, else invoiceDate
  // - Net X days: invoiceDate + term.days
  useEffect(() => {
    if (mode !== "create") return;
    if (isVendorSelectsDueDate) return;

    if (companyPaymentTerm) {
      const isDeliveryOrReceipt =
        companyPaymentTerm.code === "DUE_ON_RECEIPT" ||
        (companyPaymentTerm.name || "").toLowerCase().includes("delivery") ||
        (companyPaymentTerm.name || "").toLowerCase().includes("receipt") ||
        companyPaymentTerm.days === 0;

      if (isDeliveryOrReceipt) {
        // Payment on delivery / Due on receipt
        const targetDate = deliveryDate || invoiceDate;
        if (targetDate) {
          setDueDate(targetDate);
        }
      } else if (companyPaymentTerm.days && companyPaymentTerm.days > 0 && invoiceDate) {
        // Net days
        try {
          const invDate = parseLocalDate(invoiceDate) || new Date(invoiceDate);
          const calculated = format(addDays(invDate, companyPaymentTerm.days), "yyyy-MM-dd");
          setDueDate(calculated);
        } catch {
          // ignore invalid date
        }
      }
    }
  }, [invoiceDate, deliveryDate, companyPaymentTerm, isVendorSelectsDueDate, mode]);

  const {
    data: existingInvoice,
    isLoading: isLoadingExisting,
    isError: existingInvoiceError,
  } = useQuery({
    queryKey: queryKeys.invoice(companyId, invoiceId ?? ""),
    queryFn: () => getInvoice(invoiceId!),
    enabled: isEditing && !!companyId,
  });

  // ── Compute already-invoiced quantities per PO line ──
  // Only count non-rejected invoices. In edit mode, also exclude the current invoice
  // so its own quantities aren't double-counted.
  const alreadyInvoicedByLine = useMemo(() => Object.fromEntries(
    (selectedOrderDetails?.lineItems || []).map(line => [line.purchaseOrderLineItemId,
      Math.max(0, Number(line.quantityAccepted || 0) - Number(line.quantityInvoiceable || 0))]),
  ), [selectedOrderDetails]);

  // ── Pre-fill logic (create mode) ──
  // Uses buyer-confirmed quantities (quantityReceived) minus already-invoiced.
  // Falls back to quantityInvoiceable if the backend provides it.
  useEffect(() => {
    if (mode === "create" && selectedPOId && selectedOrderDetails && prefilledPOId !== selectedPOId) {
      const po = selectedOrderDetails;
      setCurrency(po.currency || "USD");

      // Auto-populate delivery date from the purchase order and its fulfillment history
      const autoDate = extractDeliveryDateFromOrder(po, fulfillments);
      if (autoDate) {
        setDeliveryDate(autoDate);
      }

      if (po.lineItems && po.lineItems.length > 0) {
        const invoiceableLines: FormLineItem[] = [];

        for (const line of po.lineItems) {
          const maxInvoiceable = Math.max(0, Number(line.quantityInvoiceable ?? 0));

          if (maxInvoiceable > 0) {
            // Scale tax proportionally to the invoiceable quantity
            const scaledTax = line.quantity > 0 ? (line.taxAmount / line.quantity) * maxInvoiceable : 0;
            const roundedTax = Math.round(scaledTax * 100) / 100;

            invoiceableLines.push({
              _key: generateKey(),
              purchaseOrderLineItemId: line.purchaseOrderLineItemId,
              name: line.name,
              description: line.description || "",
              quantity: maxInvoiceable,
              unitPrice: line.unitPrice,
              taxAmount: roundedTax,
              sku: line.sku || "",
              unitOfMeasure: line.unitOfMeasure || "",
              _maxInvoiceable: maxInvoiceable,
            });
          }
        }

        if (invoiceableLines.length > 0) {
          setItems(invoiceableLines);
        } else {
          setItems([]);
          const totalConfirmed = po.lineItems.reduce(
            (s, l) => s + (l.quantityAccepted ?? l.quantityReceived ?? 0),
            0
          );
          if (totalConfirmed === 0) {
            toast.error("No deliveries have been confirmed by the buyer yet. You can only invoice for confirmed quantities.");
          } else {
            toast.info("All confirmed deliveries have already been invoiced.");
          }
        }
      }
      setPrefilledPOId(selectedPOId);
    }
  }, [selectedPOId, mode, selectedOrderDetails, prefilledPOId, alreadyInvoicedByLine, fulfillments]);

  // ── Edit mode: load existing invoice data ──
  useEffect(() => {
    if (isEditing && existingInvoiceError) {
      toast.error("Couldn't load the invoice you're trying to edit.");
    }
  }, [isEditing, existingInvoiceError]);

  useEffect(() => {
    if (!existingInvoice) return;
    setSelectedPOId(existingInvoice.purchaseOrderId);
    setInvoiceNumber(existingInvoice.invoiceNumber);
    setInvoiceDate(existingInvoice.invoiceDate);
    setDueDate(existingInvoice.dueDate ?? "");
    setDeliveryDate(existingInvoice.deliveryDate ?? "");
    setCurrency(existingInvoice.currency);
    setNotes(existingInvoice.notes ?? "");
    setItems(
      existingInvoice.lineItems.map((i) => ({
        _key: i.vendorInvoiceLineItemId,
        purchaseOrderLineItemId: i.purchaseOrderLineItemId ?? "",
        name: i.name,
        description: i.description ?? "",
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        taxAmount: i.taxAmount,
        sku: i.sku ?? "",
        unitOfMeasure: i.unitOfMeasure ?? "",
        _maxInvoiceable: selectedOrderDetails?.lineItems.find(line => line.purchaseOrderLineItemId === i.purchaseOrderLineItemId)?.quantityInvoiceable ?? i.quantity,
      }))
    );
  }, [existingInvoice, selectedOrderDetails]);

  const subtotal = items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  const taxTotal = items.reduce((sum, i) => sum + (i.taxAmount ?? 0), 0);
  const total = subtotal + taxTotal;
  const totalBilledUnits = items.reduce((sum, i) => sum + (i.quantity || 0), 0);

  const invoiceNumberInputRef = useRef<HTMLInputElement>(null);
  const [invoiceNumberTouched, setInvoiceNumberTouched] = useState(false);
  const [isChangingPO, setIsChangingPO] = useState(!prefillPurchaseOrderId);

  const handleGenerateInvoiceNumber = async () => {
    const existingPOInvoices = await getInvoices({ purchaseOrderId: selectedPOId });
    const poSuffix = selectedOrderDetails?.poNumber
      ? selectedOrderDetails.poNumber.replace(/[^A-Z0-9]/gi, "").slice(-4).toUpperCase()
      : Math.floor(1000 + Math.random() * 9000).toString();
    const seq = (existingPOInvoices.length || 0) + 1;
    const generated = `INV-${new Date().getFullYear()}-${poSuffix}-${String(seq).padStart(2, "0")}`;
    setInvoiceNumber(generated);
    setInvoiceNumberTouched(false);
  };

  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const isPending = createInvoice.isPending || updateInvoice.isPending;

  const validate = (): string | null => {
    if (!selectedPOId) return "Please select a purchase order to invoice against.";
    if (!invoiceNumber.trim()) return "Please enter your Supplier Invoice Number (or click 'Generate #' to create one).";
    if (!invoiceDate) return "Please select an invoice date.";
    if (isVendorSelectsDueDate) {
      if (!dueDate) {
        return "Please select a due date for this invoice as your agreed payment terms require specifying the due date per invoice.";
      }
      if (isBefore(startOfDay(new Date(dueDate)), startOfDay(new Date()))) {
        return "Due date must be today or in the future.";
      }
      if (invoiceDate && isBefore(startOfDay(new Date(dueDate)), startOfDay(new Date(invoiceDate)))) {
        return "Due date cannot be earlier than the invoice date.";
      }
    }
    if (items.length === 0) return "No invoiceable items. The buyer must confirm receipt of deliveries before you can invoice.";
    const invalidItem = items.find((i) => !i.purchaseOrderLineItemId || !i.name.trim() || i.quantity <= 0 || i.unitPrice <= 0);
    if (invalidItem) {
      return "Every line item needs a name, a quantity greater than 0, and a unit price greater than 0.";
    }
    // Check no item exceeds its max invoiceable
    const overItem = items.find((i) => i._maxInvoiceable > 0 && i.quantity > i._maxInvoiceable);
    if (overItem) {
      return `"${overItem.name}" quantity (${overItem.quantity}) exceeds the maximum invoiceable (${overItem._maxInvoiceable}).`;
    }
    return null;
  };

  const handleSubmit = async () => {
    if (!invoiceNumber.trim()) {
      setInvoiceNumberTouched(true);
      invoiceNumberInputRef.current?.focus();
      invoiceNumberInputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    const validationError = validate();
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const lineItems: InvoiceLineItemInput[] = items.map((i) => ({
      purchaseOrderLineItemId: i.purchaseOrderLineItemId,
      name: i.name.trim(),
      description: i.description?.trim() || undefined,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      taxAmount: i.taxAmount || undefined,
      sku: i.sku?.trim() || undefined,
      unitOfMeasure: i.unitOfMeasure?.trim() || undefined,
    }));

    const payload: CreateInvoicePayload = {
      purchaseOrderId: selectedPOId,
      invoiceNumber: invoiceNumber.trim(),
      invoiceDate,
      ...(isVendorSelectsDueDate && dueDate ? { dueDate } : {}),
      deliveryDate: deliveryDate || undefined,
      currency,
      notes: notes.trim() || undefined,
      lineItems,
    };

    try {
      if (isEditing) {
        await updateInvoice.mutateAsync({ id: invoiceId!, payload });
      } else {
        await createInvoice.mutateAsync(payload);
      }
      setShowSuccess(true);
    } catch {
      // Mutation hooks already surface a toast via onError.
    }
  };

  const updateItem = (key: string, field: keyof FormLineItem, value: string | number) =>
    setItems((prev) => prev.map((i) => (i._key === key ? { ...i, [field]: value } : i)));

  const handleSuccessClose = () => {
    setShowSuccess(false);
    router.push("/invoices");
  };


  return { router, isEditing, selectedPOId, setSelectedPOId, invoiceNumber, setInvoiceNumber, invoiceDate, setInvoiceDate, dueDate, setDueDate, deliveryDate, currency, notes, setNotes, items, showSuccess, setPrefilledPOId, orders, ordersError, selectedOrderDetails, fulfillments, companyPaymentTerm, isVendorSelectsDueDate, isLoadingExisting, alreadyInvoicedByLine, subtotal, taxTotal, total, totalBilledUnits, invoiceNumberInputRef, invoiceNumberTouched, setInvoiceNumberTouched, isChangingPO, setIsChangingPO, handleGenerateInvoiceNumber, isPending, handleSubmit, updateItem, handleSuccessClose };
}
