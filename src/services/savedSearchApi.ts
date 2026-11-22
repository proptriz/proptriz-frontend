// ─── Saved searches (new-listing alerts) ──────────────────────────────────────────────

import axiosClient from "@/config/client";
import { PlaceFilter } from "@/types/property";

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
  frequency?: SavedSearchFrequency;
}

export type SavedSearchPatch = Partial<Pick<SavedSearchInput, "name" | "frequency">> & { active?: boolean };

export const MAX_KEYWORDS = 5;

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
  }
  return out;
};

export const savedSearchApi = {
  list: async (): Promise<{ items: SavedSearch[]; limit: number }> => {
    const { data } = await axiosClient.get<{ searches: SavedSearch[]; limit: number }>("/alerts/searches");
    return { items: data.searches ?? [], limit: data.limit };
  },
  // Query strings carry the keywords as one comma-separated value.
  preview: async (input: SavedSearchInput): Promise<{ count: number; capped: boolean }> => {
    const { keywords, ...rest } = input;
    const params = keywords?.length ? { ...rest, keywords: keywords.join(",") } : rest;
    const { data } = await axiosClient.get<{ count: number; capped: boolean }>("/alerts/searches/preview", { params });
    return { count: data.count, capped: !!data.capped };
  },
  create: async (input: SavedSearchInput): Promise<SavedSearch> =>
    (await axiosClient.post<{ search: SavedSearch }>("/alerts/searches", input)).data.search,
  update: async (id: string, patch: SavedSearchPatch): Promise<SavedSearch> =>
    (await axiosClient.patch<{ search: SavedSearch }>(`/alerts/searches/${id}`, patch)).data.search,
  remove: async (id: string): Promise<void> => {
    await axiosClient.delete(`/alerts/searches/${id}`);
  },
};

/** Status of a failed call, for picking the right message. */
export const savedSearchErrorStatus = (error: unknown): number | undefined =>
  (error as { response?: { status?: number } })?.response?.status;

export const savedSearchErrorMessage = (error: unknown): string =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "";
