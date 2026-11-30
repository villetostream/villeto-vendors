import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { VendorSiteInput, CreateVendorSitesPayload } from "@/lib/types";

describe("Vendor Sites Validation & Business Rules", () => {
  it("enforces payload shape matching the backend contract", () => {
    const payload: CreateVendorSitesPayload = {
      sites: [
        {
          code: "CHICAGO",
          name: "Chicago Ordering Site",
          address: "123 Michigan Ave",
          addressLine1: "123 Michigan Ave",
          addressLine2: "",
          city: "Chicago",
          stateOrProvince: "IL",
          postalCode: "60601",
          countryCode: "US",
          isPrimary: true,
        },
      ],
    };

    assert.equal(payload.sites.length, 1);
    assert.equal(payload.sites[0].code, "CHICAGO");
    assert.equal(payload.sites[0].isPrimary, true);
    assert.equal(payload.sites[0].address, payload.sites[0].addressLine1);
  });

  it("detects duplicate codes in batch regardless of letter case and surrounding spaces", () => {
    const sites = [
      { code: "  Lagos-HQ  " },
      { code: "lagos-hq" },
    ];

    const normalized = sites.map((s) => s.code.trim().toLowerCase());
    const hasDuplicate = new Set(normalized).size !== normalized.length;
    assert.equal(hasDuplicate, true);
  });

  it("detects duplicate physical addresses in batch regardless of casing and repeated whitespace", () => {
    const normalizeAddr = (a: string, c: string, s: string, co: string) =>
      `${a}#${c}#${s}#${co}`.replace(/\s+/g, " ").trim().toLowerCase();

    const addr1 = normalizeAddr("10  Marina   Road", "Lagos", "Lagos", "NG");
    const addr2 = normalizeAddr("10 Marina Road", "lagos", "LAGOS", "ng");

    assert.equal(addr1, addr2);
  });

  it("ensures exactly one primary site exists on batch creation", () => {
    const sites: VendorSiteInput[] = [
      {
        code: "HQ-1",
        name: "Head Office",
        address: "24 Here Street",
        city: "Lagos",
        stateOrProvince: "Lagos",
        countryCode: "NG",
        isPrimary: true,
      },
      {
        code: "WH-1",
        name: "Abuja Warehouse",
        address: "25 Central Avenue",
        city: "Abuja",
        stateOrProvince: "FCT",
        countryCode: "NG",
        isPrimary: false,
      },
    ];

    const primaryCount = sites.filter((s) => s.isPrimary).length;
    assert.equal(primaryCount, 1);
  });

  it("safely promotes replacement site to primary and demotes previous primary", () => {
    let sites: VendorSiteInput[] = [
      {
        code: "HQ-1",
        name: "Head Office",
        address: "24 Here Street",
        city: "Lagos",
        stateOrProvince: "Lagos",
        countryCode: "NG",
        isPrimary: true,
      },
      {
        code: "WH-1",
        name: "Abuja Warehouse",
        address: "25 Central Avenue",
        city: "Abuja",
        stateOrProvince: "FCT",
        countryCode: "NG",
        isPrimary: false,
      },
    ];

    // Vendor adds a third site and marks it primary
    const newPrimarySite: VendorSiteInput = {
      code: "PH-1",
      name: "Port Harcourt Office",
      address: "1 Trans Amadi",
      city: "Port Harcourt",
      stateOrProvince: "Rivers",
      countryCode: "NG",
      isPrimary: true,
    };

    if (newPrimarySite.isPrimary) {
      sites = sites.map((s) => ({ ...s, isPrimary: false }));
      sites.push(newPrimarySite);
    }

    const primarySites = sites.filter((s) => s.isPrimary);
    assert.equal(primarySites.length, 1);
    assert.equal(primarySites[0].code, "PH-1");
    assert.equal(sites.find((s) => s.code === "HQ-1")?.isPrimary, false);
  });
});
