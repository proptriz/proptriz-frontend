'use client';

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { FiBell, FiCheck } from "react-icons/fi";
import { useLanguage } from "@/i18n/LanguageContext";
import { interpolate } from "@/i18n/translations";
import { useAuth } from "@/context/AppContextProvider";
import {
  SavedSearchFrequency,
  SavedSearchInput,
  savedSearchApi,
  savedSearchErrorLimit,
  savedSearchErrorMessage,
  savedSearchErrorStatus,
  searchUsage,
} from "@/services/savedSearchApi";
import MoreSearchesInterest from "./MoreSearchesInterest";

interface Props {
  /** What the filter sheet currently says, already mapped to the API fields. */
  input: SavedSearchInput;
  /** The person picked a map pin or "near me", which cannot be saved yet. */
  pinOnly: boolean;
}

const SaveSearchPanel: React.FC<Props> = ({ input, pinOnly }) => {
  const { t } = useLanguage();
  const { authUser } = useAuth();

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [frequency, setFrequency] = useState<SavedSearchFrequency>("instant");
  const [count, setCount] = useState<{ count: number; capped: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  // How many searches the person has and their own limit, read once when the panel opens.
  const [usage, setUsage] = useState<{ used: number; limit: number } | null>(null);
  const [limitHit, setLimitHit] = useState(false);

  useEffect(() => {
    if (!open || !authUser) return;
    let cancelled = false;
    savedSearchApi.list().then(
      (r) => { if (!cancelled) setUsage({ used: r.items.length, limit: r.limit }); },
      () => { /* the save itself will report a limit if there is one */ },
    );
    return () => { cancelled = true; };
  }, [open, authUser]);

  const atLimit = limitHit || (usage ? searchUsage(usage.used, usage.limit).atLimit : false);
  const limitText = usage || limitHit
    ? interpolate(t("saved_err_limit"), { n: String(usage?.limit ?? "") })
    : "";

  // Count live matches for the current choices while the panel is open (debounced).
  const inputKey = JSON.stringify(input);
  useEffect(() => {
    if (!open || pinOnly) return;
    let cancelled = false;
    setCount(null);
    const timer = setTimeout(() => {
      savedSearchApi.preview(input).then(
        (r) => { if (!cancelled) setCount(r); },
        () => { if (!cancelled) setCount(null); },
      );
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pinOnly, inputKey]);

  // Any change to the filters means this is a new search again.
  useEffect(() => { setSaved(false); setError(""); }, [inputKey]);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await savedSearchApi.create({ ...input, name: name.trim() || undefined, frequency });
      setSaved(true);
      setUsage((u) => (u ? { ...u, used: u.used + 1 } : u));
    } catch (err) {
      const status = savedSearchErrorStatus(err);
      if (status === 409) {
        const limit = savedSearchErrorLimit(err) ?? usage?.limit;
        if (limit !== undefined) setUsage((u) => ({ used: Math.max(u?.used ?? limit, limit), limit }));
        setLimitHit(true);
      } else if (/already saved/i.test(savedSearchErrorMessage(err))) setError(t("saved_err_duplicate"));
      else setError(t("saved_err_generic"));
    } finally {
      setSaving(false);
    }
  };

  const matchText = !count
    ? ""
    : count.count === 0
      ? t("saved_match_none")
      : count.capped
        ? interpolate(t("saved_match_capped"), { n: String(count.count) })
        : count.count === 1
          ? t("saved_match_one")
          : interpolate(t("saved_match_many"), { n: count.count.toLocaleString() });

  const chip = (value: SavedSearchFrequency, label: string, hint: string) => (
    <button
      key={value}
      type="button"
      onClick={() => setFrequency(value)}
      aria-pressed={frequency === value}
      className={`flex-1 text-left rounded-xl border-[1.5px] px-3 py-2.5 transition-colors ${
        frequency === value ? "border-[#1e5f74] bg-[rgba(30,95,116,0.06)]" : "border-[#e5e7eb] bg-white"
      }`}
    >
      <span className="block text-xs font-bold text-[#111827]">{label}</span>
      <span className="block text-[10px] text-[#6b7280] mt-0.5">{hint}</span>
    </button>
  );

  return (
    <div className="mb-6 rounded-xl border border-[#e5e7eb] bg-[#f9fafb] p-3.5">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full flex items-center justify-center gap-2 text-sm font-semibold text-[#1e5f74]"
        >
          <FiBell size={14} /> {t("saved_alert_me")}
        </button>
      ) : !authUser ? (
        <p className="text-xs text-[#4b5563] text-center">{t("saved_sign_in")}</p>
      ) : pinOnly ? (
        <p className="text-xs text-[#4b5563]">{t("saved_pin_note")}</p>
      ) : atLimit && !saved ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-[#4b5563]" role="status">{limitText || t("saved_err_generic")}</p>
          <MoreSearchesInterest />
          <Link href="/notifications/searches" className="text-xs font-semibold text-[#1e5f74]">
            {t("saved_view")}
          </Link>
        </div>
      ) : saved ? (
        <div className="text-center">
          <p className="text-sm font-semibold text-[#15803d] flex items-center justify-center gap-1.5">
            <FiCheck size={14} /> {t("saved_done")}
          </p>
          <Link href="/notifications/searches" className="text-xs font-semibold text-[#1e5f74] mt-1.5 inline-block">
            {t("saved_view")}
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[11px] font-bold text-[#4b5563] uppercase tracking-[0.7px]">{t("saved_panel_title")}</p>

          <label className="block">
            <span className="text-[11px] font-semibold text-[#4b5563]">{t("saved_name_label")}</span>
            <input
              value={name}
              maxLength={60}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("saved_name_ph")}
              className="mt-1 w-full bg-white border-[1.5px] border-[#e5e7eb] rounded-xl px-3 py-2.5 text-sm outline-none
                         focus:border-[#1e5f74]"
            />
          </label>

          <div>
            <p className="text-[11px] font-semibold text-[#4b5563] mb-1.5">{t("saved_how_label")}</p>
            <div className="flex gap-2">
              {chip("instant", t("saved_instant"), t("saved_instant_hint"))}
              {chip("daily", t("saved_daily"), t("saved_daily_hint"))}
            </div>
          </div>

          {matchText && <p className="text-xs text-[#4b5563]" aria-live="polite">{matchText}</p>}
          {error && <p className="text-xs text-red-500" role="alert">{error}</p>}

          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="w-full py-3 rounded-xl font-bold text-sm text-white disabled:opacity-60"
            style={{ background: "linear-gradient(135deg,#143d4d,#1e5f74)" }}
          >
            {saving ? t("saved_saving") : t("saved_save_button")}
          </button>
        </div>
      )}
    </div>
  );
};

export default SaveSearchPanel;
