"use client";

import React, { ReactNode, useContext } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppContext } from "@/context/AppContextProvider";
import { useLanguage } from "@/i18n/LanguageContext";
import { MENU_ITEMS, formatUnreadBadge } from "@/constants/menu";

interface MenuLinksProps {
  /** Unread alerts count, supplied by the caller's useUnreadAlerts(). */
  unreadAlerts: number;
  /** Called after any entry is chosen, so the caller can close its popup. */
  onNavigate: () => void;
  /** Extra rows (admin link, language picker…) shown after the links, before Log out. */
  children?: ReactNode;
}

const rowClass =
  "flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#e0f0f5] transition-colors";
const iconClass =
  "w-8 h-8 rounded-[10px] flex items-center justify-center text-[15px] flex-shrink-0 bg-[#e0f0f5] text-[#1e5f74]";

/**
 * The shared list of hamburger-menu links (from MENU_ITEMS) plus a Log out
 * row for signed-in users. Rendered by both Header and NavMenu.
 */
export default function MenuLinks({ unreadAlerts, onNavigate, children }: MenuLinksProps) {
  const { authUser, signOut } = useContext(AppContext);
  const { t } = useLanguage();
  const router = useRouter();
  const badge = authUser ? formatUnreadBadge(unreadAlerts) : null;

  const handleLogout = async () => {
    onNavigate();
    await signOut();
    router.push("/");
  };

  return (
    <>
      {MENU_ITEMS.map((item) => (
        <Link key={item.link} href={item.link} onClick={onNavigate} className={rowClass}>
          <div className={iconClass}>{item.icon}</div>
          <span className="flex-1 text-[13px] font-semibold text-[#111827]">{t(item.labelKey)}</span>
          {item.showUnreadBadge && badge && (
            <span
              className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#f0a500] text-[#143d4d]
                         text-[11px] font-bold flex items-center justify-center"
              aria-label={`${badge} unread`}
            >
              {badge}
            </span>
          )}
        </Link>
      ))}

      {children}

      {authUser && (
        <button type="button" onClick={handleLogout} className={`${rowClass} w-full text-left`}>
          <div className="w-8 h-8 rounded-[10px] flex items-center justify-center text-[15px] flex-shrink-0 bg-[#fee2e2]">
            🚪
          </div>
          <span className="text-[13px] font-semibold text-[#ef4444]">{t("menu_logout")}</span>
        </button>
      )}
    </>
  );
}
