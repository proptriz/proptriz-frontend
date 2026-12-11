"use client";

// Sign-in buttons for the Android/iOS app: native Google, and Sign in with
// Apple on iOS (Apple requires it when another social sign-in is offered).
// The web uses GoogleLoginButton instead.

import { useContext } from "react";
import { FcGoogle } from "react-icons/fc";
import { FaApple } from "react-icons/fa";
import { AppContext } from "@/context/AppContextProvider";
import { isAppleSignInAvailable } from "@/lib/nativeAuth";
import { useLanguage } from "@/i18n/LanguageContext";

export default function NativeSignInButtons() {
  const { nativeSignIn, isSigningInUser } = useContext(AppContext);
  const { t } = useLanguage();

  const base =
    "w-full max-w-[320px] flex items-center justify-center gap-2.5 rounded-full py-3 px-5 text-sm font-bold " +
    "transition-transform active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed";

  return (
    <div className="flex flex-col items-center gap-3 w-full">
      {isAppleSignInAvailable() && (
        <button
          type="button"
          disabled={isSigningInUser}
          onClick={() => void nativeSignIn("apple")}
          className={`${base} bg-black text-white`}
        >
          <FaApple size={18} />
          {t("splash_apple_btn")}
        </button>
      )}
      <button
        type="button"
        disabled={isSigningInUser}
        onClick={() => void nativeSignIn("google")}
        className={`${base} bg-white text-gray-800 border border-gray-300`}
      >
        <FcGoogle size={18} />
        {t("splash_google_btn")}
      </button>
    </div>
  );
}
