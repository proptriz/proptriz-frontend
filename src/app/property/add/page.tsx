"use client";
import { propertyDetailsHref, propertyEditHref } from '@/lib/routes';

import { useState, useContext, useCallback, useEffect } from "react";
import { useRouter }      from "next/navigation";
import { toast }          from "react-toastify";

import {
  CategoryEnum, CurrencyEnum, ListForEnum, NegotiableEnum,
  PropertyStatusEnum, RenewalEnum,
  type PropertyFormData, type WizardStep,
} from "@/types/property";

import StepProgress        from "@/components/StepProgress";
import Step1Basics         from "@/components/Step1Basics";
import Step2Details        from "@/components/Step2Details";
import Step3Preview        from "@/components/Step3Preview";
import ListWithAI          from "@/components/property/ListWithAI";
import PublishSuccessModal from "@/components/property/PublishSuccessModal";
import Splash              from "@/components/shared/Splash";
import BrandLogo           from "@/components/shared/BrandLogo";
import type { Landmark }   from "@/components/PropertyLocationModal";

import { AppContext }          from "@/context/AppContextProvider";
import PropertyLocationModal   from "@/components/PropertyLocationModal";
import { createProperty, updatePropertyImage } from "@/services/propertyApi";
import { getUserSettings, hasListingContact, isContactRequiredError } from "@/services/settingsApi";
import {
  DuplicateCandidate, checkDuplicates, duplicateCandidatesFromError, duplicateDraft, isListingLimitError,
} from "@/services/listingChecks";
import { compressImage }       from "@/utils/compressImage";
import getUserPosition          from "@/utils/getUserPosition";
import logger                   from "../../../../logger.config.mjs";
import { useLanguage }          from "@/i18n/LanguageContext";
import { interpolate }          from "@/i18n/translations";

// ─────────────────────────────────────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────────────────────────────────────

// The wizard view is either the AI inline step or one of the 3 manual steps.
type WizardView  = "ai" | WizardStep;
type UploadStage = "idle" | "creating" | "uploading" | "done";

// ─────────────────────────────────────────────────────────────────────────────
// DEFAULT FORM STATE
// ─────────────────────────────────────────────────────────────────────────────
const DEFAULT_POSITION = [9.0820, 8.6753] as [number, number]

const DEFAULT_FORM: PropertyFormData = {
  title:       "",
  description: "",
  address:     "",
  price:       "0",
  currency:    CurrencyEnum.ngn,
  listedFor:   ListForEnum.rent,
  category:    CategoryEnum.house,
  status:      PropertyStatusEnum.available,
  renewPeriod: RenewalEnum.yearly,
  negotiable:  NegotiableEnum.Negotiable,
  duration:    4,
  features:    [],
  coordinates: DEFAULT_POSITION,
  photos:      [],
};

// ─────────────────────────────────────────────────────────────────────────────
// STEP VALIDATION  (only applies to manual steps 1 and 2)
// ─────────────────────────────────────────────────────────────────────────────

function validateStep(step: WizardStep, data: PropertyFormData, t: any): string | null {
  if (step === 1) {
    if (!data.title.trim())                     return t("add_val_title");
    if (!data.price || Number(data.price) <= 0) return t("add_val_price");
    if (!data.address.trim())                   return t("add_val_address");
  }
  if (step === 2) {
    if (data.photos.length === 0) return t("add_val_photos");
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// PAGE
// ─────────────────────────────────────────────────────────────────────────────

export default function AddPropertyPage() {
  const router       = useRouter();
  const { authUser } = useContext(AppContext);
  const { t }        = useLanguage();

  // ── Wizard state ─────────────────────────────────────────────────────────
  const [view,      setView]      = useState<WizardView>(1);
  const [formData,  setFormData]  = useState<PropertyFormData>(DEFAULT_FORM);
  const [defaultForm,  setDefaultForm]  = useState<PropertyFormData>(DEFAULT_FORM);
  const [aiBanner,  setAiBanner]  = useState(false);

  // ── Shared location picker ────────────────────────────────────────────────
  const [openLocPicker,   setOpenLocPicker]   = useState(false);
  const [userCoordinates, setUserCoordinates] = useState<[number, number]>(DEFAULT_POSITION);
  const [landmarks,       setLandmarks]       = useState<Landmark[]>([]);

  // ── Upload ────────────────────────────────────────────────────────────────
  const [uploadStage,    setUploadStage]    = useState<UploadStage>("idle");
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });

  // ── Success modal ─────────────────────────────────────────────────────────
  const [successModal,   setSuccessModal]   = useState(false);
  const [publishedId,    setPublishedId]    = useState("");
  const [publishedTitle, setPublishedTitle] = useState("");

  const isSubmitting = uploadStage !== "idle" && uploadStage !== "done";

  // ── Contact details ───────────────────────────────────────────────────────
  // A listing needs a phone, WhatsApp or email on the profile so people can reach
  // the owner. Checked before the form is filled in; the server checks again.
  const [contactMissing, setContactMissing] = useState(false);

  // ── Similar listing of the owner's own (soft warning) ─────────────────────
  // Checked when the preview opens (location and price are in). Publishing then
  // needs an explicit "this is a different unit".
  const [dupes, setDupes] = useState<DuplicateCandidate[]>([]);
  const [differentUnit, setDifferentUnit] = useState(false);
  const dupeKey = JSON.stringify(view === 3 ? duplicateDraft(formData) : null);
  useEffect(() => {
    if (view !== 3 || !authUser) return;
    let live = true;
    checkDuplicates(duplicateDraft(formData)).then((c) => { if (live) { setDupes(c); setDifferentUnit(false); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dupeKey, authUser]);
  useEffect(() => {
    if (!authUser) return;
    let live = true;
    getUserSettings().then((s) => { if (live) setContactMissing(!hasListingContact(s)); });
    return () => { live = false; };
  }, [authUser]);

  // ── Location ───────────────────────────────────────────────────────────
  const fetchLocation = useCallback(async () => {
    const [lat, lng] = await getUserPosition();
    setUserCoordinates([lat, lng]);
    setFormData({...DEFAULT_FORM, coordinates: [lat, lng]});
    setDefaultForm({...DEFAULT_FORM, coordinates: [lat, lng]});
  }, []);

  useEffect(() => {
    fetchLocation();
  }, [authUser, fetchLocation]);
  
  // ── Form update ───────────────────────────────────────────────────────────
  const update = useCallback((partial: Partial<PropertyFormData>) => {
    setFormData((prev) => ({ ...prev, ...partial }));
  }, []);

  // ── Location picker ───────────────────────────────────────────────────────
  const openLocationPicker = useCallback(async () => {
    try {
      const coords = await getUserPosition();
      setUserCoordinates(coords);
    } catch (err) {
      logger.warn("getUserPosition failed:", err);
    }
    setOpenLocPicker(true);
  }, []);

  const handleLocationSelect = useCallback((lat: number, lng: number) => {
    update({ coordinates: [lat, lng] });
    toast.success(`${t("add_toast_pinned")}: (${lat.toFixed(5)}, ${lng.toFixed(5)})`);
  }, [update]);

  // ── Navigation ────────────────────────────────────────────────────────────

  const goNext = () => {
    if (view === "ai") return;                               // AI step uses its own button
    const err = validateStep(view as WizardStep, formData, t);
    if (err) { toast.warn(err); return; }
    if ((view as number) < 3) setView((v) => ((v as number) + 1) as WizardStep);
  };

  const goBack = () => {
    if (isSubmitting) return;
    if (view === "ai") { setView(1); return; }              // AI → Step 1  (no router call)
    if (view === 1)    { router.back(); return; }           // Step 1 → previous screen
    setView((v) => ((v as number) - 1) as WizardStep);     // Step N → Step N-1
  };

  // ── AI extraction callback ────────────────────────────────────────────────
  //
  // ListWithAI calls this when extraction succeeds.
  // We merge the normalised data + photos into formData, show the gold banner,
  // and jump straight to Step 3 (Preview) — all in-process with no routing.
  // No sessionStorage, no window.__aiPhotos, no cross-page state.
  const handleExtracted = useCallback(
    (data: Omit<PropertyFormData, "photos">, photos: File[]) => {
      // A Nigerian postcode written in the description ("... postcode LA-11-U34-ZR-63") is carried
      // into the location step, where it is checked against the pin.
      const typedCode = `${data.description} ${data.address}`
        .toUpperCase()
        .match(/\b[A-Z]{2}[\s-]?\d{2}[\s-]?[A-Z]\d{2}[\s-]?[A-Z]{2}[\s-]?\d{2}\b/)?.[0];
      setFormData({ ...defaultForm, ...data, photos, ...(typedCode ? { postcodeInput: typedCode } : {}) });
      setAiBanner(true);
      setView(3);
    },
    [defaultForm],
  );

  // ── Photo upload helper ───────────────────────────────────────────────────
  const uploadPhotosSequentially = async (
    propertyId: string,
    photos:     File[],
  ): Promise<{ success: number; failed: number }> => {
    let success = 0, failed = 0;
    for (let i = 0; i < photos.length; i++) {
      setUploadProgress({ current: i + 1, total: photos.length });
      try {
        const compressed = await compressImage(photos[i]);
        const res = await updatePropertyImage(propertyId, compressed);
        if (!res?.success) throw new Error("Upload rejected by server");
        success++;
      } catch (err) {
        failed++;
        logger.warn(`Photo ${i + 1}/${photos.length} failed:`, err);
      }
    }
    return { success, failed };
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!authUser) { toast.error(t("add_val_login")); return; }
    if (dupes.length && !differentUnit) { toast.warn(t("add_dup_confirm_needed")); return; }
    // if (requiresOnboarding) return router.push("/profile/edit");

    setUploadStage("creating");

    const fd = new FormData();
    fd.append("title",       formData.title);
    fd.append("price",       formData.price);
    fd.append("currency",    formData.currency);
    fd.append("address",     formData.address);
    fd.append("listed_for",  formData.listedFor);
    fd.append("category",    formData.category);
    fd.append("description", formData.description);
    fd.append("duration",    formData.duration.toString());
    fd.append("negotiable",  String(formData.negotiable === NegotiableEnum.Negotiable));
    fd.append("status",      formData.status);
    fd.append("latitude",    String(formData.coordinates[0]));
    fd.append("longitude",   String(formData.coordinates[1]));
    fd.append("features",    JSON.stringify(formData.features));
    if (formData.postcodeInput?.trim()) {
      fd.append("postcode_input", formData.postcodeInput.trim());
    }
    if (formData.listedFor === ListForEnum.rent) {
      fd.append("period", formData.renewPeriod.toLowerCase());
    }
    // Only after the owner ticked "this is a different unit".
    if (dupes.length && differentUnit) fd.append("allow_duplicate", "true");

    let newPropertyId: string;
    try {
      const result  = await createProperty(fd);
      newPropertyId = result._id;
    } catch (err: unknown) {
      setUploadStage("idle");
      if (isContactRequiredError(err)) {
        setContactMissing(true);
        return;
      }
      const serverDupes = duplicateCandidatesFromError(err);
      if (serverDupes) {
        setDupes(serverDupes);
        setDifferentUnit(false);
        setView(3);
        toast.warn(t("add_dup_title"));
        return;
      }
      if (isListingLimitError(err)) {
        toast.error(t("add_limit_reached"));
        return;
      }
      toast.error(err instanceof Error ? err.message : t("add_toast_failed"));
      return;
    }

    if (formData.photos.length > 0) {
      setUploadStage("uploading");
      setUploadProgress({ current: 0, total: formData.photos.length });
      const { success, failed } = await uploadPhotosSequentially(
        newPropertyId, formData.photos
      );
      if (failed > 0) {
        toast.warn(interpolate(t("add_toast_photos_warn"), { s: success, f: failed }));
      } else {
        toast.success(t("add_toast_listed_photos"));
      }
    } else {
      toast.success(t("add_toast_listed"));
    }

    setUploadStage("done");
    await new Promise((r) => setTimeout(r, 600));

    // Capture before reset
    const doneTitle = formData.title;

    // Full wizard reset — wizard is clean when modal closes
    setFormData({...defaultForm, coordinates: userCoordinates});
    setView(1);
    setAiBanner(false);
    setUploadStage("idle");
    setUploadProgress({ current: 0, total: 0 });

    // Show success modal with four navigation choices
    setPublishedId(newPropertyId);
    setPublishedTitle(doneTitle);
    setSuccessModal(true);
  };

  // ── CTA label ─────────────────────────────────────────────────────────────
  const ctaLabel =
    uploadStage === "creating"    ? t("add_cta_creating")
    : uploadStage === "uploading" ? interpolate(t("add_cta_uploading"), { cur: uploadProgress.current, total: uploadProgress.total })
    : uploadStage === "done"      ? t("add_cta_published")
    : view === 1                  ? t("add_cta_next")
    : view === 2                  ? t("add_cta_preview")
    : t("add_cta_publish");

  if (!authUser) return <Splash showFooter />;

  if (contactMissing) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: "#f5f7f9" }}>
        <div className="max-w-sm w-full bg-white rounded-2xl p-6 text-center shadow-sm" role="alert">
          <p className="text-base font-bold text-[#111827] mb-2">{t("add_contact_title")}</p>
          <p className="text-sm text-[#4b5563] mb-5">{t("add_contact_body")}</p>
          <button
            type="button"
            onClick={() => router.push(`/profile/edit?next=${encodeURIComponent("/property/add")}`)}
            className="w-full py-3 rounded-xl font-bold text-sm text-white"
            style={{ background: "linear-gradient(135deg,#143d4d,#1e5f74)" }}
          >
            {t("add_contact_cta")}
          </button>
          <button type="button" onClick={() => router.back()} className="mt-3 text-xs font-semibold text-[#6b7280]">
            {t("saved_cancel")}
          </button>
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────
  return (
    <>
      <div
        className="page-scroll pb-10"
        style={{ background: "#f5f7f9", fontFamily: "'DM Sans', sans-serif" }}
      >

        {/* ════════════════════════════════════════════════════════════════
            TEAL HERO HEADER
        ════════════════════════════════════════════════════════════════ */}
        <div
          className="px-5 pt-14 pb-0"
          style={{ background: "linear-gradient(160deg,#143d4d 0%,#1e5f74 100%)" }}
        >
          {/* Decorative rings */}
          <div
            className="absolute inset-x-0 top-0 overflow-hidden h-36 pointer-events-none"
            aria-hidden
          >
            <div style={{ position: "absolute", top: -40, right: -40, width: 180, height: 180, borderRadius: "50%", border: "1px solid rgba(240,165,0,0.12)" }} />
            <div style={{ position: "absolute", top:  20, right:  60, width: 100, height: 100, borderRadius: "50%", border: "1px solid rgba(255,255,255,0.06)" }} />
          </div>

          {/* Top row */}
          <div className="flex items-center gap-3.5 pb-4 relative z-10">
            <button
              type="button"
              onClick={goBack}
              disabled={isSubmitting}
              className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0
                         text-white bg-white/15 border border-white/25 transition-all
                         hover:bg-white/25 active:scale-95
                         disabled:opacity-40 disabled:cursor-not-allowed"
              aria-label="Go back"
            >
              ←
            </button>

            <div className="flex-1 min-w-0">
              {view === "ai" ? (
                <>
                  <div className="flex items-center gap-2">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                      <path d="M12 2L13.8 8.2L20 10L13.8 11.8L12 18L10.2 11.8L4 10L10.2 8.2L12 2Z" fill="#f0a500" />
                      <path d="M19 16L19.9 18.9L22 20L19.9 21.1L19 24L18.1 21.1L16 20L18.1 18.9L19 16Z" fill="#f0a500" opacity="0.6" />
                      <path d="M5 3L5.7 5.3L8 6L5.7 6.7L5 9L4.3 6.7L2 6L4.3 5.3L5 3Z" fill="#f0a500" opacity="0.5" />
                    </svg>
                    <h1
                      className="text-white text-[22px] font-black leading-tight"
                      style={{ fontFamily: "'Raleway', sans-serif" }}
                    >
                      {t("add_ai_title")}
                    </h1>
                  </div>
                  <p className="text-white/70 text-[13px] mt-0.5">
                    {t("add_ai_subtitle")}
                  </p>
                </>
              ) : (
                <>
                  <h1
                    className="text-white text-[22px] font-black leading-tight"
                    style={{ fontFamily: "'Raleway', sans-serif" }}
                  >
                    {t("add_title")}
                  </h1>
                  <p className="text-white/70 text-[13px] mt-0.5 truncate">
                    {interpolate(t("add_subtitle"), { name: authUser.display_name ?? "there" })}
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 flex-shrink-0">
              <BrandLogo variant="mark" theme="light" size={36} linkTo="/" />
              <span
                className="text-white font-black text-[15px] tracking-tight hidden md:inline-block"
                style={{ fontFamily: "'Raleway', sans-serif" }}
              >
                <span style={{ color: "#f0a500" }}>Prop</span>Triz
              </span>
            </div>
          </div>

          {/* "List with AI" entry pill — only shown on Step 1 */}
          {view === 1 && (
            <div className="pb-4 relative z-10">
              <button
                type="button"
                onClick={() => setView("ai")}
                className="w-full flex items-center justify-center gap-2.5 py-3 rounded-2xl
                           text-[13px] font-bold transition-all active:scale-[0.98]"
                style={{
                  background: "linear-gradient(135deg,rgba(240,165,0,0.18),rgba(240,165,0,0.08))",
                  border:     "1.5px solid rgba(240,165,0,0.45)",
                  color:      "#f0a500",
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                  <path d="M12 2L13.8 8.2L20 10L13.8 11.8L12 18L10.2 11.8L4 10L10.2 8.2L12 2Z" fill="#f0a500" />
                  <path d="M19 16L19.9 18.9L22 20L19.9 21.1L19 24L18.1 21.1L16 20L18.1 18.9L19 16Z" fill="#f0a500" opacity="0.6" />
                  <path d="M5 3L5.7 5.3L8 6L5.7 6.7L5 9L4.3 6.7L2 6L4.3 5.3L5 3Z" fill="#f0a500" opacity="0.5" />
                </svg>
                {t("add_ai_entry")}
              </button>
            </div>
          )}

          {/* Step progress bar — handles the "ai" view */}
          <StepProgress currentStep={view} />
        </div>

        {/* ════════════════════════════════════════════════════════════════
            AI PREFILL BANNER  (Step 3 only, after AI extraction)
        ════════════════════════════════════════════════════════════════ */}
        {aiBanner && view === 3 && (
          <div
            className="mx-4 mt-3 px-4 py-3 rounded-2xl flex items-center gap-3"
            style={{
              background: "linear-gradient(135deg,#fffbeb,#fef3c7)",
              border:     "1.5px solid rgba(240,165,0,0.4)",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="flex-shrink-0">
              <path d="M12 2L13.8 8.2L20 10L13.8 11.8L12 18L10.2 11.8L4 10L10.2 8.2L12 2Z" fill="#f0a500" />
              <path d="M19 16L19.9 18.9L22 20L19.9 21.1L19 24L18.1 21.1L16 20L18.1 18.9L19 16Z" fill="#f0a500" opacity="0.6" />
            </svg>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-bold text-[#92400e] leading-tight">
                {t("add_ai_filled")}
              </p>
              <p className="text-[11px] text-[#b45309] mt-0.5">
                {t("add_ai_filled_sub")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAiBanner(false)}
              className="text-[#b45309] text-lg flex-shrink-0 leading-none active:scale-90 transition-all"
            >
              ×
            </button>
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            UPLOAD PROGRESS BANNER
        ════════════════════════════════════════════════════════════════ */}
        {isSubmitting && (
          <div
            className="mx-4 mt-3 px-4 py-3 rounded-2xl flex items-center gap-3"
            style={{
              background: "linear-gradient(135deg,#143d4d,#1e5f74)",
              boxShadow:  "0 4px 16px rgba(30,95,116,0.28)",
            }}
          >
            <div
              className="w-8 h-8 rounded-full border-[3px] animate-spin flex-shrink-0"
              style={{ borderColor: "rgba(255,255,255,0.2)", borderTopColor: "white" }}
            />
            <div className="flex-1 min-w-0">
              <p className="text-white text-[13px] font-bold leading-tight truncate">
                {uploadStage === "creating"
                  ? t("add_banner_creating")
                  : interpolate(t("add_banner_uploading"), { cur: uploadProgress.current, total: uploadProgress.total })}
              </p>
              <p className="text-white/55 text-[11px] mt-0.5">
                {uploadStage === "creating"
                  ? t("add_banner_creating_sub")
                  : t("add_banner_uploading_sub")}
              </p>
            </div>
            {uploadStage === "uploading" && uploadProgress.total > 0 && (
              <div className="flex items-center gap-1 flex-shrink-0">
                {Array.from({ length: uploadProgress.total }).map((_, i) => (
                  <div
                    key={i}
                    className="rounded-full transition-all duration-300"
                    style={{
                      width:      i < uploadProgress.current ? 8 : 5,
                      height:     i < uploadProgress.current ? 8 : 5,
                      background: i < uploadProgress.current
                        ? "#f0a500"
                        : "rgba(255,255,255,0.25)",
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ════════════════════════════════════════════════════════════════
            FORM BODY
        ════════════════════════════════════════════════════════════════ */}
        <div className="px-4 pt-5 pb-4">
          {view === "ai" && (
            <ListWithAI
              onExtracted={handleExtracted}
              onOpenLocationPicker={openLocationPicker}
              pinnedCoordinates={formData.coordinates}
            />
          )}
          {view === 1 && (
            <Step1Basics
              data={formData}
              onUpdate={update}
              onOpenLocationPicker={openLocationPicker}
            />
          )}
          {view === 2 && (
            <Step2Details data={formData} onUpdate={update} />
          )}
          {view === 3 && dupes.length > 0 && (
            <div className="mx-0 mb-3 rounded-2xl p-4" role="alert"
              style={{ background: "#fffbeb", border: "1.5px solid rgba(240,165,0,0.45)" }}>
              <p className="text-[13px] font-bold text-[#92400e]">{t("add_dup_title")}</p>
              <p className="text-xs text-[#92400e] mt-1">{t("add_dup_body")}</p>
              <ul className="mt-2 flex flex-col gap-2">
                {dupes.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-semibold text-[#111827]">{d.title}</span>
                    <span className="flex gap-3 shrink-0 text-xs font-semibold">
                      <a href={propertyDetailsHref(d.id)} target="_blank" rel="noreferrer" className="text-[#1e5f74] underline">{t("add_dup_view")}</a>
                      <a href={propertyEditHref(d.id)} className="text-[#1e5f74] underline">{t("add_dup_edit")}</a>
                    </span>
                  </li>
                ))}
              </ul>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#111827] mt-3">
                <input type="checkbox" checked={differentUnit} onChange={(e) => setDifferentUnit(e.target.checked)} />
                {t("add_dup_continue")}
              </label>
            </div>
          )}
          {view === 3 && (
            <Step3Preview
              data={formData}
              onUpdate={update}
              onOpenLocationPicker={openLocationPicker}
            />
          )}
        </div>

        {/* ════════════════════════════════════════════════════════════════
            BOTTOM ACTION BAR
            The AI step renders its own full-width Extract CTA inside
            <ListWithAI> so the bar is hidden when view === "ai".
        ════════════════════════════════════════════════════════════════ */}
        {view !== "ai" && (
          <div className="flex items-center gap-3 px-4 mt-4 pb-6">
            {view > 1 && (
              <button
                type="button"
                onClick={goBack}
                disabled={isSubmitting}
                className="w-[50px] h-[50px] rounded-full bg-white border-[1.5px] border-[#e5e7eb]
                           flex items-center justify-center text-lg text-[#4b5563] flex-shrink-0
                           shadow-[0_2px_8px_rgba(0,0,0,0.08)] transition-all active:scale-95
                           disabled:opacity-40 disabled:cursor-not-allowed"
                onMouseEnter={(e) => {
                  if (!isSubmitting)
                    (e.currentTarget as HTMLButtonElement).style.borderColor = "#1e5f74";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLButtonElement).style.borderColor = "#e5e7eb";
                }}
                aria-label="Previous step"
              >
                ←
              </button>
            )}

            <button
              type="button"
              onClick={view < 3 ? goNext : handleSubmit}
              disabled={isSubmitting}
              className="flex-1 py-[14px] rounded-xl text-white text-[15px] font-bold
                         flex items-center justify-center gap-2.5
                         transition-all duration-200 active:scale-[0.98]
                         disabled:cursor-not-allowed"
              style={{
                background:  "linear-gradient(135deg,#143d4d 0%,#1e5f74 100%)",
                boxShadow:   isSubmitting ? "none" : "0 4px 20px rgba(30,95,116,0.4)",
                opacity:     isSubmitting ? 0.75 : 1,
                fontFamily:  "'Raleway', sans-serif",
              }}
              onMouseEnter={(e) => {
                if (!isSubmitting)
                  (e.currentTarget as HTMLButtonElement).style.boxShadow =
                    "0 6px 24px rgba(30,95,116,0.55)";
              }}
              onMouseLeave={(e) => {
                if (!isSubmitting)
                  (e.currentTarget as HTMLButtonElement).style.boxShadow =
                    "0 4px 20px rgba(30,95,116,0.4)";
              }}
            >
              {isSubmitting && (
                <svg
                  className="animate-spin h-4 w-4 text-white flex-shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                >
                  <circle className="opacity-25" cx="12" cy="12" r="10"
                    stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor"
                    d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
              )}
              <span className="truncate">{ctaLabel}</span>
            </button>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════
          LOCATION PICKER MODAL  (shared by all views)
      ════════════════════════════════════════════════════════════════ */}
      <PropertyLocationModal
        isOpen={openLocPicker}
        onClose={() => setOpenLocPicker(false)}
        userCoordinates={formData.coordinates}
        fallbackCoordinates={userCoordinates}
        onLocationSelect={handleLocationSelect}
        onLandmarksSelect={(selected) => setLandmarks(selected)}
        initialLandmarks={landmarks}
      />

      {/* ════════════════════════════════════════════════════════════════
          PUBLISH SUCCESS MODAL
      ════════════════════════════════════════════════════════════════ */}
      <PublishSuccessModal
        isOpen={successModal}
        propertyId={publishedId}
        propertyTitle={publishedTitle}
        onClose={() => setSuccessModal(false)}
      />
    </>
  );
}
