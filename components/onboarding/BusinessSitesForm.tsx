"use client";

import { useState, useMemo, useEffect } from "react";
import {
  MessageSquareMore,
  Pencil,
  Trash2,
  Plus,
  ArrowRight,
  AlertCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Checkbox } from "@/components/ui/Checkbox";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/Modal";
import { cn } from "@/lib/utils";
import { VendorSiteInput } from "@/lib/types";
import { toast } from "sonner";

interface BusinessSitesFormProps {
  initialSites?: VendorSiteInput[];
  onContinue: (sites: VendorSiteInput[]) => void | Promise<void>;
  onBack: () => void;
  isLoading?: boolean;
  readOnly?: boolean;
}

interface SiteFormValues {
  id?: string;
  code: string;
  name: string;
  address: string;
  city: string;
  stateOrProvince: string;
  postalCode: string;
  countryCode: string;
  isPrimary: boolean;
}

const EMPTY_SITE: SiteFormValues = {
  code: "",
  name: "",
  address: "",
  city: "",
  stateOrProvince: "",
  postalCode: "",
  countryCode: "NG",
  isPrimary: false,
};

export function BusinessSitesForm({
  initialSites = [],
  onContinue,
  onBack,
  isLoading = false,
  readOnly = false,
}: BusinessSitesFormProps) {
  const [sites, setSites] = useState<VendorSiteInput[]>(() => {
    if (initialSites.length > 0) return initialSites;
    return [];
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [siteEntries, setSiteEntries] = useState<SiteFormValues[]>([EMPTY_SITE]);
  const [activeSiteTab, setActiveSiteTab] = useState<number>(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, Record<string, string>>>({});

  const isFormValid = useMemo(() => {
    if (siteEntries.length === 0) return false;
    return siteEntries.every(
      (entry) =>
        entry.code.trim() &&
        entry.name.trim() &&
        entry.address.trim() &&
        entry.city.trim() &&
        entry.stateOrProvince.trim() &&
        entry.countryCode.trim()
    );
  }, [siteEntries]);

  const hasPrimarySite = useMemo(
    () => sites.some((s) => s.isPrimary),
    [sites]
  );

  // Close modal when initialSites changes (e.g. company switch)
  useEffect(() => {
    setModalOpen(false);
    setEditingIndex(null);
    setActiveSiteTab(0);
  }, [initialSites]);

  const openAddModal = () => {
    if (readOnly) return;
    if (sites.length >= 30) {
      toast.error("You can add up to 30 sites in one submission.");
      return;
    }
    setEditingIndex(null);
    setSiteEntries([
      {
        ...EMPTY_SITE,
        isPrimary: sites.length === 0,
      },
    ]);
    setActiveSiteTab(0);
    setFieldErrors({});
    setModalOpen(true);
  };

  const openEditModal = (index: number) => {
    if (readOnly) return;
    const site = sites[index];
    if (!site) return;
    setEditingIndex(index);
    setSiteEntries([
      {
        id: site.id,
        code: site.code,
        name: site.name,
        address: site.address || site.addressLine1 || "",
        city: site.city,
        stateOrProvince: site.stateOrProvince,
        postalCode: site.postalCode || "",
        countryCode: site.countryCode || "NG",
        isPrimary: Boolean(site.isPrimary),
      },
    ]);
    setActiveSiteTab(0);
    setFieldErrors({});
    setModalOpen(true);
  };

  const addSiteEntry = () => {
    if (sites.length + siteEntries.length >= 30) {
      toast.error("You can add up to 30 sites in one submission.");
      return;
    }
    const newIdx = siteEntries.length;
    setSiteEntries((prev) => [
      ...prev,
      {
        ...EMPTY_SITE,
        countryCode: prev[prev.length - 1]?.countryCode || "NG",
        isPrimary: false,
      },
    ]);
    setActiveSiteTab(newIdx);
  };

  const removeSiteEntry = (index: number) => {
    if (siteEntries.length <= 1) return;
    setSiteEntries((prev) => {
      const updated = prev.filter((_, idx) => idx !== index);
      if (
        !updated.some((s) => s.isPrimary) &&
        !sites.some((s) => s.isPrimary) &&
        updated.length > 0
      ) {
        updated[0].isPrimary = true;
      }
      return updated;
    });
    setActiveSiteTab((prev) => (prev >= index ? Math.max(0, prev - 1) : prev));
  };

  const updateSiteEntry = (
    index: number,
    field: keyof SiteFormValues,
    value: any
  ) => {
    setSiteEntries((prev) =>
      prev.map((entry, idx) => {
        if (idx !== index) return entry;
        return { ...entry, [field]: value };
      })
    );
  };

  const handlePrimaryChange = (index: number, checked: boolean) => {
    setSiteEntries((prev) =>
      prev.map((entry, idx) => ({
        ...entry,
        isPrimary: idx === index ? checked : checked ? false : entry.isPrimary,
      }))
    );
  };

  const handleDeleteSite = (index: number) => {
    if (readOnly) return;
    const targetSite = sites[index];
    const newSites = sites.filter((_, idx) => idx !== index);

    // If deleting the primary site and others exist, reassign primary to the first site
    if (targetSite.isPrimary && newSites.length > 0) {
      newSites[0].isPrimary = true;
      toast.info(`"${newSites[0].name}" has been set as the primary site.`);
    }

    setSites(newSites);
    toast.success("Site removed.");
  };

  const validateModalForm = (): boolean => {
    const normalizeAddr = (a: string, c: string, s: string, co: string) =>
      `${a}#${c}#${s}#${co}`.replace(/\s+/g, " ").toLowerCase();

    // 1. Check duplicates within the batch being added
    const seenCodes = new Set<string>();
    const seenAddrs = new Set<string>();

    for (let i = 0; i < siteEntries.length; i++) {
      const entry = siteEntries[i];
      const codeKey = entry.code.trim().toLowerCase();
      const addrKey = normalizeAddr(
        entry.address.trim(),
        entry.city.trim(),
        entry.stateOrProvince.trim(),
        entry.countryCode.trim()
      );

      if (seenCodes.has(codeKey)) {
        toast.error(`Site code "${entry.code}" is duplicated in this submission.`);
        return false;
      }
      seenCodes.add(codeKey);

      if (seenAddrs.has(addrKey)) {
        toast.error(`Site address "${entry.address}" is duplicated in this submission.`);
        return false;
      }
      seenAddrs.add(addrKey);
    }

    // 2. Check duplicates against existing sites on the list
    for (let i = 0; i < siteEntries.length; i++) {
      const entry = siteEntries[i];
      const codeKey = entry.code.trim().toLowerCase();
      const addrKey = normalizeAddr(
        entry.address.trim(),
        entry.city.trim(),
        entry.stateOrProvince.trim(),
        entry.countryCode.trim()
      );

      const duplicateCode = sites.find((s, idx) => {
        if (editingIndex !== null && idx === editingIndex) return false;
        return s.code.trim().toLowerCase() === codeKey;
      });
      if (duplicateCode) {
        toast.error(`Site code "${entry.code}" is already registered.`);
        return false;
      }

      const duplicateAddr = sites.find((s, idx) => {
        if (editingIndex !== null && idx === editingIndex) return false;
        const sAddr = s.address || s.addressLine1 || "";
        return (
          normalizeAddr(sAddr, s.city, s.stateOrProvince, s.countryCode) ===
          addrKey
        );
      });
      if (duplicateAddr) {
        toast.error(
          `Site address "${entry.address}" already exists in your sites.`
        );
        return false;
      }
    }

    return true;
  };

  const handleSaveModalSite = () => {
    if (!validateModalForm()) return;

    const newSitesToAdd: VendorSiteInput[] = siteEntries.map((entry) => ({
      id:
        entry.id ||
        (editingIndex !== null ? sites[editingIndex]?.id : undefined),
      code: entry.code.trim(),
      name: entry.name.trim(),
      address: entry.address.trim(),
      addressLine1: entry.address.trim(),
      addressLine2: "",
      city: entry.city.trim(),
      stateOrProvince: entry.stateOrProvince.trim(),
      postalCode: entry.postalCode.trim() || undefined,
      countryCode: entry.countryCode.trim().toUpperCase(),
      isPrimary: entry.isPrimary,
    }));

    let updatedSites: VendorSiteInput[] = [];

    if (editingIndex !== null) {
      const single = newSitesToAdd[0];
      updatedSites = sites.map((s, idx) => {
        if (idx === editingIndex) return single;
        if (single.isPrimary) return { ...s, isPrimary: false };
        return s;
      });
    } else {
      const hasNewPrimary = newSitesToAdd.some((s) => s.isPrimary);
      if (hasNewPrimary) {
        updatedSites = sites.map((s) => ({ ...s, isPrimary: false }));
      } else {
        updatedSites = [...sites];
      }

      if (updatedSites.length === 0 && !hasNewPrimary && newSitesToAdd.length > 0) {
        newSitesToAdd[0].isPrimary = true;
      }

      updatedSites = [...updatedSites, ...newSitesToAdd];
    }

    if (!updatedSites.some((s) => s.isPrimary) && updatedSites.length > 0) {
      updatedSites[0].isPrimary = true;
    }

    setSites(updatedSites);
    setModalOpen(false);
    toast.success(
      editingIndex !== null
        ? "Site updated."
        : newSitesToAdd.length > 1
        ? `${newSitesToAdd.length} sites added to list.`
        : "Site added."
    );
  };

  const handleContinue = () => {
    if (sites.length === 0) {
      toast.error("Please add at least one business site to continue.");
      return;
    }

    const primaryCount = sites.filter((s) => s.isPrimary).length;
    if (primaryCount === 0) {
      toast.error("Please designate one site as your primary vendor site.");
      return;
    }
    if (primaryCount > 1) {
      toast.error("There can only be one primary vendor site. Please adjust your sites.");
      return;
    }

    onContinue(sites);
  };

  return (
    <div className="w-full max-w-2xl flex flex-col h-full min-h-0 px-4 pt-2 pb-6 mx-auto">
      <div className="bg-white rounded-2xl shadow-sm border border-border/50 mb-6 flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Header */}
        <div className="shrink-0 p-8 pb-4 border-b border-border/30 bg-white relative z-10">
          <h2 className="text-2xl font-bold text-foreground mb-1">
            Business Site(s)
          </h2>
          <p className="text-sm text-muted-foreground">
            You can enter business sites you want to transact with.
          </p>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-8 pt-6 space-y-4">
          {/* Sites list or Empty state */}
          {sites.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center border-2 border-dashed border-border/80 rounded-2xl bg-slate-50/50 p-8">
              <div className="h-12 w-12 rounded-2xl bg-teal-50 border border-teal-100 flex items-center justify-center text-[#00B29A]">
                <MessageSquareMore className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-foreground">
                  No business sites added yet
                </h3>
                <p className="text-xs text-muted-foreground max-w-sm">
                  You must record at least one operating location (such as your headquarters or branch office) before proceeding.
                </p>
              </div>
              {!readOnly && (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  className="mt-2 bg-[#00B29A] hover:bg-[#009E88] rounded-xl text-white font-medium"
                  onClick={openAddModal}
                >
                  <Plus className="h-4 w-4 mr-1.5" />
                  Add Business Site
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {sites.map((site, index) => {
                const displayAddress = [
                  site.address || site.addressLine1,
                  site.city,
                  site.stateOrProvince,
                  site.countryCode,
                ]
                  .filter(Boolean)
                  .join(" · ");

                return (
                  <div
                    key={`${site.code}-${index}`}
                    className="p-4 rounded-xl border border-border/60 bg-white flex items-center justify-between hover:border-border transition-all"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* Icon container */}
                      <div className="h-10 w-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0 text-slate-500">
                        <MessageSquareMore className="h-5 w-5" />
                      </div>

                      <div className="min-w-0">
                        {/* Code + Primary badge */}
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-xs font-semibold text-foreground">
                            {site.code}
                          </span>
                          {site.isPrimary && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#E8FAF6] text-[#00A88F] border border-[#B2EFE5]">
                              Primary
                            </span>
                          )}
                        </div>

                        {/* Site Name */}
                        <p className="text-sm font-semibold text-foreground truncate">
                          {site.name}
                        </p>

                        {/* Address */}
                        <p className="text-xs text-muted-foreground truncate">
                          {displayAddress}
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    {!readOnly && (
                      <div className="flex items-center gap-2 shrink-0 ml-3">
                        <button
                          type="button"
                          onClick={() => openEditModal(index)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                          title="Edit site"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSite(index)}
                          className="p-1.5 rounded-lg text-rose-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                          title="Delete site"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* + Add Site Button (when sites already exist) */}
          {!readOnly && sites.length > 0 && (
            <div>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:opacity-85 transition-opacity py-1 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Site
              </button>
            </div>
          )}
        </div>

        {/* Footer buttons */}
        <div className="shrink-0 p-6 pt-4 border-t border-border/40 bg-white">
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="px-8 rounded-xl font-medium"
              onClick={onBack}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={sites.length === 0 || isLoading}
              className={cn(
                "flex-1 rounded-xl font-medium",
                sites.length === 0
                  ? "bg-[#80D7CC] text-white disabled:opacity-100 cursor-not-allowed hover:bg-[#80D7CC]"
                  : "bg-[#00B29A] hover:bg-[#009E88] text-white cursor-pointer"
              )}
              loading={isLoading}
              onClick={handleContinue}
            >
              Continue <ArrowRight className="h-4 w-4 ml-1.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Add / Edit Site Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent size="lg" className="max-h-[90vh] flex flex-col p-6">
          <div className="flex items-center justify-between pb-3 border-b border-border/40 shrink-0">
            <div>
              <DialogTitle className="text-xl font-bold text-foreground">
                {editingIndex !== null ? "Edit Site" : "Add Business Site(s)"}
              </DialogTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {editingIndex !== null
                  ? "Update details for this business location."
                  : "You can add multiple sites at once in this submission and choose which one is primary."}
              </p>
            </div>
          </div>

          <DialogDescription className="sr-only">
            Enter business site details such as site code, name, address, and city.
          </DialogDescription>

          {/* Site Tabs Header: clearly surfaces multi-site support */}
          {editingIndex === null && (
            <div className="flex items-center justify-between pt-3 pb-2 border-b border-border/60 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto py-1 max-w-[70%]">
                {siteEntries.map((entry, idx) => {
                  const label =
                    entry.name.trim() || entry.code.trim() || `Site ${idx + 1}`;
                  const isActive = activeSiteTab === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveSiteTab(idx)}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer border shrink-0",
                        isActive
                          ? "bg-[#00B29A] text-white border-[#00B29A] shadow-xs"
                          : "bg-white text-slate-700 border-border hover:bg-slate-50"
                      )}
                    >
                      <span className="truncate max-w-[100px]">{label}</span>
                      {entry.isPrimary && (
                        <span
                          className={cn(
                            "px-1.5 py-0.2 rounded-full text-[9px] font-bold",
                            isActive
                              ? "bg-white/25 text-white"
                              : "bg-[#E8FAF6] text-[#00A88F] border border-[#B2EFE5]"
                          )}
                        >
                          Primary
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {siteEntries.length < 30 && (
                <button
                  type="button"
                  onClick={addSiteEntry}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#00B29A] bg-[#E8FAF6] hover:bg-[#d8f5ef] border border-[#B2EFE5] transition-colors shrink-0 cursor-pointer ml-2"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Site
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto pr-1 py-3 space-y-4">
            {siteEntries.length > 1 && editingIndex === null && (
              <div className="flex items-center justify-between pb-1">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Editing Site {activeSiteTab + 1} of {siteEntries.length}
                </span>
                <button
                  type="button"
                  onClick={() => removeSiteEntry(activeSiteTab)}
                  className="inline-flex items-center gap-1 text-xs text-rose-500 hover:text-rose-700 font-medium cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove this site
                </button>
              </div>
            )}

            {/* Inputs for currently active site */}
            {(() => {
              const currentEntry =
                siteEntries[activeSiteTab] || siteEntries[0] || EMPTY_SITE;
              const currentIdx = activeSiteTab;

              return (
                <div className="space-y-4">
                  {/* Row 1: Site code & Site name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">
                        Site code
                      </label>
                      <Input
                        placeholder="e.g #12343"
                        value={currentEntry.code}
                        onChange={(e) =>
                          updateSiteEntry(currentIdx, "code", e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">
                        Site name
                      </label>
                      <Input
                        placeholder="e.g Nigeria Branch"
                        value={currentEntry.name}
                        onChange={(e) =>
                          updateSiteEntry(currentIdx, "name", e.target.value)
                        }
                      />
                    </div>
                  </div>

                  {/* Row 2: Address */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-foreground">
                      Address
                    </label>
                    <Input
                      placeholder="123 First Street"
                      value={currentEntry.address}
                      onChange={(e) =>
                        updateSiteEntry(currentIdx, "address", e.target.value)
                      }
                    />
                  </div>

                  {/* Row 3: City & State/Province */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">
                        City
                      </label>
                      <Input
                        placeholder="Ikeja"
                        value={currentEntry.city}
                        onChange={(e) =>
                          updateSiteEntry(currentIdx, "city", e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">
                        State/Province
                      </label>
                      <Input
                        placeholder="Lagos"
                        value={currentEntry.stateOrProvince}
                        onChange={(e) =>
                          updateSiteEntry(
                            currentIdx,
                            "stateOrProvince",
                            e.target.value
                          )
                        }
                      />
                    </div>
                  </div>

                  {/* Row 4: Postal code & Country code */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">
                        Postal code
                      </label>
                      <Input
                        placeholder="442304"
                        value={currentEntry.postalCode}
                        onChange={(e) =>
                          updateSiteEntry(currentIdx, "postalCode", e.target.value)
                        }
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">
                        Country code
                      </label>
                      <Input
                        placeholder="NG"
                        maxLength={2}
                        value={currentEntry.countryCode}
                        onChange={(e) =>
                          updateSiteEntry(
                            currentIdx,
                            "countryCode",
                            e.target.value.toUpperCase()
                          )
                        }
                        className="uppercase"
                      />
                    </div>
                  </div>

                  {/* Primary Site Radio Selection Card */}
                  <div
                    onClick={() => handlePrimaryChange(currentIdx, true)}
                    className={cn(
                      "p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between",
                      currentEntry.isPrimary
                        ? "bg-[#E8FAF6] border-[#00B29A]/50 ring-1 ring-[#00B29A]/20"
                        : "bg-slate-50/70 border-border hover:bg-slate-100/70"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          "h-5 w-5 rounded-full border flex items-center justify-center transition-colors shrink-0",
                          currentEntry.isPrimary
                            ? "border-[#00B29A] bg-[#00B29A]"
                            : "border-slate-300 bg-white"
                        )}
                      >
                        {currentEntry.isPrimary && (
                          <div className="h-2 w-2 rounded-full bg-white" />
                        )}
                      </div>
                      <div>
                        <span className="text-xs sm:text-sm font-semibold text-slate-800">
                          Make this the primary vendor site
                        </span>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {currentEntry.isPrimary
                            ? "This site will be designated as the primary business location."
                            : "Click to select this site as the primary location instead."}
                        </p>
                      </div>
                    </div>

                    {currentEntry.isPrimary && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00B29A] text-white shrink-0">
                        Primary
                      </span>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* + Add Another Site secondary button */}
            {editingIndex === null && (
              <button
                type="button"
                onClick={addSiteEntry}
                className="w-full py-2.5 rounded-xl border border-dashed border-[#00B29A]/50 bg-[#E8FAF6]/40 text-[#00B29A] hover:bg-[#E8FAF6] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Another Site ({siteEntries.length} currently queued)
              </button>
            )}
          </div>

          {/* Modal Action Button */}
          <div className="pt-3 border-t border-border/40 shrink-0">
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={!isFormValid}
              className={cn(
                "w-full h-12 rounded-2xl font-semibold text-white transition-all text-sm sm:text-base",
                !isFormValid
                  ? "bg-[#80D7CC] text-white disabled:opacity-100 cursor-not-allowed hover:bg-[#80D7CC]"
                  : "bg-[#00B29A] hover:bg-[#009E88] shadow-sm shadow-[#00B29A]/20 cursor-pointer"
              )}
              onClick={handleSaveModalSite}
            >
              {editingIndex !== null
                ? "Save Changes"
                : siteEntries.length > 1
                ? `Add ${siteEntries.length} Sites`
                : "Add Site"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
