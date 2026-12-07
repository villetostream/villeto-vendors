import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  resolveEntitySelectionState,
  getLifecycleStatusBadge,
} from "../../lib/utils/legal-entity";
import type { VendorLegalEntity } from "../../lib/types";

function makeEntity(overrides: Partial<VendorLegalEntity> = {}): VendorLegalEntity {
  return {
    relationshipId: "rel-1",
    relationshipStatus: "approved",
    lifecycleStatus: "active",
    onboardingStatus: "completed",
    purchasingEnabled: true,
    invoicingEnabled: true,
    paymentEnabled: true,
    legalEntityId: "le-1",
    code: "PRIMARY",
    legalName: "Primary Legal Entity Ltd",
    displayName: "Primary Entity",
    isDefault: true,
    ...overrides,
  };
}

describe("Legal Entity Workspace Gate & Lifecycle Resolution", () => {
  it("auto-selects when a company has exactly 1 active legal entity", () => {
    const entities = [makeEntity({ legalEntityId: "le-a", relationshipId: "rel-a" })];
    const result = resolveEntitySelectionState(entities, null);

    assert.equal(result.mode, "auto_select");
    assert.equal(result.autoSelectEntity?.legalEntityId, "le-a");
    assert.equal(result.activeEntities.length, 1);
  });

  it("auto-selects the single active entity when another entity is only pending invitation", () => {
    const entities = [
      makeEntity({ legalEntityId: "le-a", lifecycleStatus: "active" }),
      makeEntity({
        legalEntityId: "le-b",
        relationshipId: "rel-b",
        relationshipStatus: "pending",
        lifecycleStatus: "pending_vendor_action",
      }),
    ];
    const result = resolveEntitySelectionState(entities, null);

    assert.equal(result.mode, "auto_select");
    assert.equal(result.autoSelectEntity?.legalEntityId, "le-a");
    assert.equal(result.otherEntities.length, 1);
  });

  it("requires explicit selection when a company has 2+ active entities and none selected", () => {
    const entities = [
      makeEntity({ legalEntityId: "le-a", legalName: "Entity A" }),
      makeEntity({ legalEntityId: "le-b", relationshipId: "rel-b", legalName: "Entity B" }),
    ];
    const result = resolveEntitySelectionState(entities, null);

    assert.equal(result.mode, "selection_required");
    assert.equal(result.selectedEntity, null);
    assert.equal(result.activeEntities.length, 2);
  });

  it("returns selected when activeLegalEntityId matches an active entity in the company", () => {
    const entities = [
      makeEntity({ legalEntityId: "le-a", legalName: "Entity A" }),
      makeEntity({ legalEntityId: "le-b", relationshipId: "rel-b", legalName: "Entity B" }),
    ];
    const result = resolveEntitySelectionState(entities, "le-b");

    assert.equal(result.mode, "selected");
    assert.equal(result.selectedEntity?.legalEntityId, "le-b");
  });

  it("ignores stale activeLegalEntityId from a different company and requires selection", () => {
    const entities = [
      makeEntity({ legalEntityId: "le-a" }),
      makeEntity({ legalEntityId: "le-b", relationshipId: "rel-b" }),
    ];
    const result = resolveEntitySelectionState(entities, "le-from-old-company");

    assert.equal(result.mode, "selection_required");
  });

  it("maps canonical lifecycleStatus values to readable badges", () => {
    assert.equal(getLifecycleStatusBadge("pending_vendor_action").label, "Action Required");
    assert.equal(getLifecycleStatusBadge("pending_company_approval").label, "Pending Approval");
    assert.equal(getLifecycleStatusBadge("active").label, "Active");
    assert.equal(getLifecycleStatusBadge("rejected").label, "Changes Requested");
  });
});
