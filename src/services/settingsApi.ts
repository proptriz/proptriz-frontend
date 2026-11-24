import axiosClient from "@/config/client";
import { UserSettingsType } from "@/types";
import logger from "../../logger.config.mjs"
import { toast } from "react-toastify";
import { handleApiError } from "@/utils/errorHandler"; 

/** The fields the profile form may change. Server fields (_id, user, image URL, dates) are never sent back. */
export const EDITABLE_SETTINGS_FIELDS = ["user_type", "brand", "email", "phone", "whatsapp", "social_handles"] as const;

/**
 * Settings as multipart form data. Objects (social handles) go as JSON:
 * `String(object)` sent "[object Object]", which the server rejected, so saving
 * an existing profile failed. Empty strings are kept: they mean "clear it".
 */
export function settingsFormData(settings: Partial<UserSettingsType>, image?: File): FormData {
  const formData = new FormData();
  if (image) formData.append("image", image);
  const values = settings as Record<string, unknown>;
  for (const key of EDITABLE_SETTINGS_FIELDS) {
    const value = values[key];
    if (value === undefined || value === null) continue;
    formData.append(key, typeof value === "object" ? JSON.stringify(value) : String(value));
  }
  return formData;
}

/** A listing needs one way to reach the owner: phone, WhatsApp or email on the profile (the server checks too). */
export const hasListingContact = (s: Partial<UserSettingsType> | null | undefined): boolean =>
  [s?.phone, s?.whatsapp, s?.email].some((v) => typeof v === "string" && v.trim() !== "");

/** The server refused to list because the profile has no contact details. */
export const isContactRequiredError = (err: unknown): boolean => {
  const r = (err as { response?: { status?: number; data?: { code?: string } } })?.response;
  return r?.status === 422 && r?.data?.code === "contact_required";
};

/** Where to go back to after the profile is saved; only paths on this site. */
export const safeNextPath = (next: string | null | undefined): string | null =>
  next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : null;

export const addOrUpdateUserSettings = async (settings: Partial<UserSettingsType>, image?:File) => {
  const formData = settingsFormData(settings, image);

  try {
    const res = await axiosClient.post(`/settings/add`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    if (res.status===200){
      // toast.success(res.data.message || "Settings updated successfully");
      logger.info("User settings updated:", res.data);
      return res.data;
    }
    throw new Error(res.data.message || "Failed to update settings");
  } catch (error) {
    handleApiError(error, "Failed to update settings");
    throw error;
  }
}

export const getUserSettings = async (): Promise<UserSettingsType | null> => {
  try {
    const res = await axiosClient.get(`/settings`);
    return res.data as UserSettingsType;
  } catch (error) {
    handleApiError(error, "Failed to load user settings");
    return null;
  }
}