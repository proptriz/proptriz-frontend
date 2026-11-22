// Geography filter for the admin dashboard: Country > State/Region >
// LGA/Subregion > District/area. Plain functions (no React) so they can be
// unit-tested; the values go to the API and into the page URL as
// ?country=&region=&subregion=&area=.

export const GEO_LEVELS = ["country", "region", "subregion", "area"] as const;
export type GeoLevel = typeof GEO_LEVELS[number];
export type GeoValue = Partial<Record<GeoLevel, string>>;

export interface GeoOption {
  value: string;
  label: string;
  count: number;
}

export const GEO_LEVEL_LABEL: Record<GeoLevel, string> = {
  country: "Country",
  region: "State / region",
  subregion: "LGA / subregion",
  area: "District / area",
};

/** Keeps only contiguous levels: a region without a country is dropped, and so on. */
export function normalizeGeo(geo: GeoValue): GeoValue {
  const out: GeoValue = {};
  for (const level of GEO_LEVELS) {
    const v = geo[level]?.trim();
    if (!v) break;
    out[level] = v;
  }
  return out;
}

/** Set one level; every level below it is cleared (a new state means a new LGA list). */
export function setGeoLevel(geo: GeoValue, level: GeoLevel, value: string): GeoValue {
  const out: GeoValue = {};
  for (const l of GEO_LEVELS) {
    if (l === level) {
      if (value) out[l] = value;
      break;
    }
    if (geo[l]) out[l] = geo[l];
  }
  return normalizeGeo(out);
}

/** The parent levels whose options a level needs; null when the level cannot be chosen yet. */
export function parentFor(geo: GeoValue, level: GeoLevel): GeoValue | null {
  const g = normalizeGeo(geo);
  const idx = GEO_LEVELS.indexOf(level);
  const parent: GeoValue = {};
  for (const l of GEO_LEVELS.slice(0, idx)) {
    if (!g[l]) return null;
    parent[l] = g[l];
  }
  return parent;
}

export const geoParams = (geo: GeoValue): Record<string, string> => ({ ...normalizeGeo(geo) } as Record<string, string>);

export const geoFromSearch = (search: URLSearchParams): GeoValue =>
  normalizeGeo(Object.fromEntries(GEO_LEVELS.map((l) => [l, search.get(l) ?? ""])));

/** The page URL's query with the geography replaced (other params are kept). */
export function searchWithGeo(search: string, geo: GeoValue): string {
  const p = new URLSearchParams(search);
  for (const l of GEO_LEVELS) p.delete(l);
  for (const [k, v] of Object.entries(geoParams(geo))) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const isGeoSet = (geo: GeoValue) => !!normalizeGeo(geo).country;
