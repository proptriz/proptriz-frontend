// ─── Saved searches (new-listing alerts) ──────────────────────────────────────────────

import axiosClient from "@/config/client";
import { PlaceFilter, PlaceTier } from "@/types/property";

export type SavedSearchFrequency = "instant" | "daily";

export interface SavedSearch {
  id: string;
  name: string;
  listed_for: "rent" | "sale" | null;
  category: string | null;
  min_price: number | null;
  max_price: number | null;
  keywords: string[];
  location: {
    kind: "postcode" | "place";
    postcode?: string | null;
    place?: { country?: string; region?: string; subregion?: string; area?: string } | null;
    label?: string | null;
    /** Set when saved from a map pin: how wide the area is. */
    tier?: PlaceTier | null;
  } | null;
  frequency: SavedSearchFrequency;
  active: boolean;
  match_count: number;
  last_matched_at: string | null;
  created_at: string;
}

/** Body for create and for the preview query. Fields left out mean "any". */
export interface SavedSearchInput {
  name?: string;
  listed_for?: "rent" | "sale";
  category?: string;
  min_price?: number;
  max_price?: number;
  keywords?: string[];
  postcode?: string;
  place_country?: string;
  place_region?: string;
  place_subregion?: string;
  place_area?: string;
  location_label?: string;
  /** Map pin or "near me". The server saves the area it falls in, never the point. */
  pin_lat?: number;
  pin_lng?: number;
  pin_tier?: PlaceTier;
  frequency?: SavedSearchFrequency;
}

/** Pin tiers in the order the chooser shows them (narrow to wide). */
export const PIN_TIERS: PlaceTier[] = ["area", "district", "subregion", "region"];
export const DEFAULT_PIN_TIER: PlaceTier = "district";

export interface SavedSearchPreview {
  count: number;
  capped: boolean;
  /** Pin searches only: the area it would be saved as. */
  location?: { label: string | null; tier: PlaceTier | null };
}

export type SavedSearchPatch = Partial<Pick<SavedSearchInput, "name" | "frequency">> & { active?: boolean };

export const MAX_KEYWORDS = 5;

/** Feature name for "Want more saved searches? Tell us". */
export const MORE_SAVED_SEARCHES = "more_saved_searches";

/** How many searches a person has against their own limit. Above it is allowed (older searches are kept). */
export const searchUsage = (used: number, limit: number) => ({
  used,
  limit,
  atLimit: used >= limit,
  overLimit: used > limit,
});

/** Split the free-text keyword box into the words the server accepts (max 5, each 2–30 chars). */
export const keywordsFromText = (text: string): string[] => {
  const seen = new Set<string>();
  for (const raw of text.split(/[\s,;]+/)) {
    const word = raw.trim().toLowerCase();
    if (word.length >= 2 && word.length <= 30) seen.add(word);
    if (seen.size >= MAX_KEYWORDS) break;
  }
  return [...seen];
};

/** Map the filter sheet's current choices to a saved-search body. */
export const searchInputFromFilter = (f: {
  place: PlaceFilter | null;
  listedFor: "all" | "sale" | "rent";
  propertyType?: string;
  priceMin: number;
  priceMax: number;
  priceCeiling: number;
  description: string;
  /** Map pin or "near me", used only when no postcode or place is chosen. */
  pin?: { lat: number; lng: number } | null;
  pinTier?: PlaceTier;
}): SavedSearchInput => {
  const out: SavedSearchInput = {};
  if (f.listedFor !== "all") out.listed_for = f.listedFor;
  if (f.propertyType) out.category = f.propertyType;
  if (f.priceMin > 0) out.min_price = f.priceMin;
  if (f.priceMax < f.priceCeiling) out.max_price = f.priceMax;
  const keywords = keywordsFromText(f.description);
  if (keywords.length) out.keywords = keywords;
  if (f.place) {
    out.location_label = f.place.label;
    if (f.place.kind === "postcode") out.postcode = f.place.code;
    else {
      out.place_country = f.place.country;
      if (f.place.region) out.place_region = f.place.region;
      if (f.place.subregion) out.place_subregion = f.place.subregion;
      if (f.place.area) out.place_area = f.place.area;
    }
  } else if (f.pin && Number.isFinite(f.pin.lat) && Number.isFinite(f.pin.lng)) {
    // One location style per request: a pin only when there is no postcode or place.
    out.pin_lat = f.pin.lat;
    out.pin_lng = f.pin.lng;
    out.pin_tier = f.pinTier ?? DEFAULT_PIN_TIER;
  }
  return out;
};

/** True when the body describes a map-pin search. */
export const isPinSearch = (input: SavedSearchInput): boolean =>
  input.pin_lat !== undefined && input.pin_lng !== undefined;

export const savedSearchApi = {
  list: async (): Promise<{ items: SavedSearch[]; limit: number }> => {
    const { data } = await axiosClient.get<{ searches: SavedSearch[]; limit: number }>("/alerts/searches");
    return { items: data.searches ?? [], limit: data.limit };
  },
  // Query strings carry the keywords as one comma-separated value.
  preview: async (input: SavedSearchInput): Promise<SavedSearchPreview> => {
    const { keywords, ...rest } = input;
    const params = keywords?.length ? { ...rest, keywords: keywords.join(",") } : rest;
    const { data } = await axiosClient.get<SavedSearchPreview>("/alerts/searches/preview", { params });
    return { count: data.count, capped: !!data.capped, ...(data.location ? { location: data.location } : {}) };
  },
  create: async (input: SavedSearchInput): Promise<SavedSearch> =>
    (await axiosClient.post<{ search: SavedSearch }>("/alerts/searches", input)).data.search,
  update: async (id: string, patch: SavedSearchPatch): Promise<SavedSearch> =>
    (await axiosClient.patch<{ search: SavedSearch }>(`/alerts/searches/${id}`, patch)).data.search,
  remove: async (id: string): Promise<void> => {
    await axiosClient.delete(`/alerts/searches/${id}`);
  },
  /** "I would use this". Safe to call twice. */
  registerInterest: async (feature: string): Promise<void> => {
    await axiosClient.post("/alerts/interest", { feature });
  },
};

/** Status of a failed call, for picking the right message. */
export const savedSearchErrorStatus = (error: unknown): number | undefined =>
  (error as { response?: { status?: number } })?.response?.status;

export const savedSearchErrorMessage = (error: unknown): string =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "";

/** The limit the server sent with a 409, when it did. */
export const savedSearchErrorLimit = (error: unknown): number | undefined => {
  const limit = (error as { response?: { data?: { limit?: unknown } } })?.response?.data?.limit;
  return typeof limit === "number" ? limit : undefined;
};
