import type { Translations } from "@/i18n/translations";

/**
 * The hamburger-menu entries, shared by Header and NavMenu.
 * Labels are translation keys so every locale gets the same menu.
 */
export interface MenuItem {
  icon: string;
  labelKey: keyof Translations;
  link: string;
  /** Show the unread-alerts count next to this entry. */
  showUnreadBadge?: boolean;
}

export const MENU_ITEMS: readonly MenuItem[] = [
  { icon: "🏡", labelKey: "menu_home",          link: "/"                      },
  { icon: "👤", labelKey: "menu_my_profile",    link: "/profile"               },
  { icon: "✏️", labelKey: "menu_edit_profile",  link: "/profile/edit"          },
  { icon: "🏠", labelKey: "menu_list_property", link: "/property/add"          },
  { icon: "🤝", labelKey: "menu_become_agent",  link: "/profile/become-agent"  },
  { icon: "🔔", labelKey: "alerts_inbox_title", link: "/notifications", showUnreadBadge: true },
  { icon: "⚙️", labelKey: "menu_notifications", link: "/profile/notifications" },
  { icon: "🔒", labelKey: "menu_privacy",       link: "/privacy-policy"        },
  { icon: "📋", labelKey: "menu_terms",         link: "/terms-of-service"      },
  { icon: "❓", labelKey: "menu_faq",           link: "/profile/faq"           },
];

/** Badge text for an unread count: nothing at zero, "99+" past 99. */
export function formatUnreadBadge(count: number): string | null {
  if (!count || count < 1) return null;
  return count > 99 ? "99+" : String(count);
}
