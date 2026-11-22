"use client";

import { useCallback, useEffect, useState } from "react";
import { adminApi } from "@/services/adminApi";
import {
  GEO_LEVELS, GEO_LEVEL_LABEL, GeoLevel, GeoOption, GeoValue, geoFromSearch, normalizeGeo, parentFor, searchWithGeo, setGeoLevel,
} from "@/services/adminGeo";
import { Select } from "@/components/admin/ui";

/** Geography kept in the page URL (?country=&region=&subregion=&area=), so a filtered view can be shared or reloaded. */
export function useGeoInUrl(): [GeoValue, (next: GeoValue) => void] {
  const [geo, setGeo] = useState<GeoValue>({});
  useEffect(() => {
    setGeo(geoFromSearch(new URLSearchParams(window.location.search)));
  }, []);
  const update = useCallback((next: GeoValue) => {
    const clean = normalizeGeo(next);
    setGeo(clean);
    const url = `${window.location.pathname}${searchWithGeo(window.location.search, clean)}`;
    window.history.replaceState(window.history.state, "", url);
  }, []);
  return [geo, update];
}

function LevelSelect({ geo, level, onChange }: { geo: GeoValue; level: GeoLevel; onChange: (v: GeoValue) => void }) {
  const parent = parentFor(geo, level);
  const parentKey = JSON.stringify(parent);
  const [options, setOptions] = useState<GeoOption[] | null>(null);

  useEffect(() => {
    if (!parent) { setOptions(null); return; }
    let live = true;
    setOptions(null);
    adminApi.geoOptions(parent).then(
      (r) => live && setOptions(r.options),
      () => live && setOptions([]),
    );
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parentKey]);

  if (!parent) return null;
  const value = geo[level] ?? "";
  const known = options ?? [];
  // Keep a value from the URL selectable even before (or without) its option loading.
  const list = value && !known.some((o) => o.value === value) ? [{ value, label: value, count: 0 }, ...known] : known;
  return (
    <Select
      ariaLabel={GEO_LEVEL_LABEL[level]}
      value={value}
      onChange={(v) => onChange(setGeoLevel(geo, level, v))}
      options={[
        { value: "", label: options === null ? `${GEO_LEVEL_LABEL[level]}…` : `Any ${GEO_LEVEL_LABEL[level].toLowerCase()}` },
        ...list.map((o) => ({ value: o.value, label: o.count ? `${o.label} (${o.count.toLocaleString()})` : o.label })),
      ]}
    />
  );
}

/** Cascading Country > State/Region > LGA/Subregion > District/area selects. Counts are listings. */
export default function GeoFilter({ value, onChange }: { value: GeoValue; onChange: (v: GeoValue) => void }) {
  return (
    <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Geography">
      {GEO_LEVELS.map((level) => <LevelSelect key={level} geo={value} level={level} onChange={onChange} />)}
      {value.country && (
        <button type="button" className="text-xs font-semibold text-gray-500 hover:underline" onClick={() => onChange({})}>
          Clear area
        </button>
      )}
    </div>
  );
}
