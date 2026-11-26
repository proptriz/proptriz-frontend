"use client";

import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageContext";
import {
  RequestFailure,
  resolveAll,
  setRequestFailureListener,
} from "@/lib/requestErrors";

/**
 * Modal shown when a backend request fails unexpectedly (network down,
 * timeout, 5xx). Retry re-sends every request that is waiting; Dismiss hands
 * the original errors back to the code that made the requests.
 * See src/lib/requestErrors.ts for which errors come here.
 */
export default function RequestErrorOverlay() {
  const { t } = useLanguage();
  const [failures, setFailures] = useState<RequestFailure[]>([]);

  useEffect(() => setRequestFailureListener(setFailures), []);

  if (failures.length === 0) return null;

  const latest = failures[failures.length - 1];
  const message = latest.kind === "network" ? t("reqerr_network") : t("reqerr_server");

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 px-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="reqerr-title"
      aria-describedby="reqerr-message"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.25)]">
        <div className="text-3xl mb-2" aria-hidden>
          {latest.kind === "network" ? "📡" : "⚠️"}
        </div>
        <h2
          id="reqerr-title"
          className="text-[17px] font-extrabold text-[#143d4d]"
          style={{ fontFamily: "'Raleway', sans-serif" }}
        >
          {t("reqerr_title")}
        </h2>
        <p id="reqerr-message" className="mt-1.5 text-[13px] text-[#4b5563]">
          {message}
        </p>
        {latest.serverMessage && (
          <p className="mt-2 text-[12px] text-[#9ca3af] break-words">{latest.serverMessage}</p>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => resolveAll("dismiss")}
            className="flex-1 py-2.5 rounded-xl text-[13px] font-bold bg-[#f3f4f6] text-[#4b5563]"
          >
            {t("reqerr_dismiss")}
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => resolveAll("retry")}
            className="flex-1 py-2.5 rounded-xl text-[13px] font-bold text-white"
            style={{ background: "linear-gradient(135deg,#143d4d,#1e5f74)" }}
          >
            {t("common_retry")}
          </button>
        </div>
      </div>
    </div>
  );
}
