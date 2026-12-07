import type { CanonicalLifecycleStatus, VendorLegalEntity } from "@/lib/types";

export function isLegalEntityActive(entity?: VendorLegalEntity | null): boolean {
  if (!entity) return false;
  const lifecycle = (entity.lifecycleStatus ?? "").trim().toLowerCase();
  if (lifecycle) {
    return lifecycle === "active";
  }
  return (entity.relationshipStatus ?? "").trim().toLowerCase() === "approved";
}

export interface EntitySelectionResolution {
  mode: "none" | "auto_select" | "selected" | "selection_required";
  autoSelectEntity: VendorLegalEntity | null;
  selectedEntity: VendorLegalEntity | null;
  activeEntities: VendorLegalEntity[];
  otherEntities: VendorLegalEntity[];
}

/**
 * Pure decision function for the multi-entity workspace gate:
 * - If 0 active entities exist: mode = "none" (do not trap vendor; allow standard view/onboarding).
 * - If activeLegalEntityId already matches an active entity in the list: mode = "selected".
 * - If exactly 1 active entity exists: mode = "auto_select" (select silently & attach header).
 * - If 2+ active entities exist and none is validly selected: mode = "selection_required"
 *   (render the Legal Entity Gate until the vendor explicitly chooses one).
 */
export function resolveEntitySelectionState(
  entities: VendorLegalEntity[],
  activeLegalEntityId: string | null
): EntitySelectionResolution {
  const safeList = Array.isArray(entities) ? entities.filter(Boolean) : [];
  const activeEntities = safeList.filter(isLegalEntityActive);
  const otherEntities = safeList.filter((e) => !isLegalEntityActive(e));

  if (activeEntities.length === 0) {
    return {
      mode: "none",
      autoSelectEntity: null,
      selectedEntity: null,
      activeEntities,
      otherEntities,
    };
  }

  if (activeLegalEntityId) {
    const matched = activeEntities.find((e) => e.legalEntityId === activeLegalEntityId);
    if (matched) {
      return {
        mode: "selected",
        autoSelectEntity: null,
        selectedEntity: matched,
        activeEntities,
        otherEntities,
      };
    }
  }

  if (activeEntities.length === 1) {
    return {
      mode: "auto_select",
      autoSelectEntity: activeEntities[0],
      selectedEntity: activeEntities[0],
      activeEntities,
      otherEntities,
    };
  }

  return {
    mode: "selection_required",
    autoSelectEntity: null,
    selectedEntity: null,
    activeEntities,
    otherEntities,
  };
}

export function getLifecycleStatusBadge(status?: CanonicalLifecycleStatus | null): {
  label: string;
  bg: string;
  color: string;
  dot: string;
} {
  const s = (status ?? "").trim().toLowerCase();
  switch (s) {
    case "active":
      return {
        label: "Active",
        bg: "bg-emerald-50",
        color: "text-emerald-700",
        dot: "bg-emerald-500",
      };
    case "pending_vendor_action":
      return {
        label: "Action Required",
        bg: "bg-amber-50",
        color: "text-amber-700",
        dot: "bg-amber-500",
      };
    case "pending_company_approval":
      return {
        label: "Pending Approval",
        bg: "bg-blue-50",
        color: "text-blue-700",
        dot: "bg-blue-500",
      };
    case "invited":
      return {
        label: "Invited",
        bg: "bg-amber-50",
        color: "text-amber-700",
        dot: "bg-amber-500",
      };
    case "rejected":
      return {
        label: "Changes Requested",
        bg: "bg-rose-50",
        color: "text-rose-700",
        dot: "bg-rose-500",
      };
    case "suspended":
      return {
        label: "Suspended",
        bg: "bg-slate-100",
        color: "text-slate-600",
        dot: "bg-slate-400",
      };
    case "inactive":
      return {
        label: "Inactive",
        bg: "bg-slate-100",
        color: "text-slate-600",
        dot: "bg-slate-400",
      };
    default:
      return {
        label: status ? String(status).replace(/_/g, " ") : "Unknown",
        bg: "bg-slate-100",
        color: "text-slate-600",
        dot: "bg-slate-400",
      };
  }
}
