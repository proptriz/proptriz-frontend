'use client';

import React, { useState } from "react";
import { FiCheck } from "react-icons/fi";
import { useLanguage } from "@/i18n/LanguageContext";
import { MORE_SAVED_SEARCHES, savedSearchApi } from "@/services/savedSearchApi";

/**
 * "Want more saved searches? Tell us": shown when a person is at their limit.
 * Records interest once per person (repeating it is harmless on the server).
 */
const MoreSearchesInterest: React.FC<{ className?: string }> = ({ className = "" }) => {
  const { t } = useLanguage();
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");

  const send = async () => {
    setState("sending");
    try {
      await savedSearchApi.registerInterest(MORE_SAVED_SEARCHES);
      setState("done");
    } catch {
      setState("failed");
    }
  };

  if (state === "done") {
    return (
      <p className={`text-xs font-semibold text-[#15803d] flex items-center gap-1.5 ${className}`} aria-live="polite">
        <FiCheck size={13} /> {t("saved_more_thanks")}
      </p>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={send}
        disabled={state === "sending"}
        className="text-xs font-semibold text-[#1e5f74] underline underline-offset-2 disabled:opacity-60"
      >
        {t("saved_more_interest")}
      </button>
      {state === "failed" && <p className="text-xs text-red-500 mt-1" role="alert">{t("saved_err_generic")}</p>}
    </div>
  );
};

export default MoreSearchesInterest;
