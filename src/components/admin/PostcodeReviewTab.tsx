"use client";
import { propertyDetailsHref } from '@/lib/routes';

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { adminApi, adminError } from "@/services/adminApi";
import { AdminPostcodeReview, AdminPostcodeRow, AdminRecheckBudget, PostcodeReason } from "@/types/admin";
import { Badge, Button, ErrorNote, Loading, Pager, SearchInput, Table, fmt, fmtDate, inputCls } from "@/components/admin/ui";
import GeoFilter from "@/components/admin/GeoFilter";
import { GeoValue } from "@/services/adminGeo";

const REASONS: { value: PostcodeReason; label: string; hint: string }[] = [
  { value: "unverified", label: "Unverified", hint: "Has a postcode, but the pin is too far from it" },
  { value: "low_confidence", label: "Low confidence", hint: "Nearest postcode unit is more than 75 m from the pin" },
  { value: "not_found", label: "Not found", hint: "Checked, no postcode near the pin" },
  { value: "never_checked", label: "Never checked", hint: "NIPOST was down or the listing predates postcodes (scripts/backfillPostcodes.ts)" },
];

/** Postcode tab of the review page: Nigerian listings whose postcode needs a look. */
export default function PostcodeReviewTab() {
  const [reason, setReason] = useState<PostcodeReason>("unverified");
  // Country is always Nigeria here; the filter starts at the state.
  const [geo, setGeo] = useState<GeoValue>({ country: "NG" });
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminPostcodeReview | null>(null);
  const [budget, setBudget] = useState<AdminRecheckBudget | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [code, setCode] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [d, b] = await Promise.all([
        adminApi.postcodeReview({
          reason, q: q || undefined, page, limit: 25,
          region: geo.region, subregion: geo.subregion, district: geo.area,
        }),
        adminApi.recheckBudget(),
      ]);
      setData(d); setBudget(b); setPicked([]);
    } catch (err) {
      setError(adminError(err, "Could not load the postcode review"));
    }
  }, [reason, q, page, geo.region, geo.subregion, geo.area]);
  useEffect(() => { load(); }, [load]);
  const onSearch = useCallback((v: string) => { setQ(v); setPage(1); }, []);

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); toast.success(done); load(); }
    catch (err) { toast.error(adminError(err)); }
    finally { setBusy(false); }
  };

  const recheckPicked = () => run(async () => {
    const r = await adminApi.recheckPostcodes(picked);
    const failed = r.results.filter((x) => !x.ok).length;
    if (failed) toast.warn(`${failed} could not be rechecked`);
  }, `Rechecked ${picked.length}`);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 25 ? p : [...p, id]));

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-2">
        {REASONS.map((r) => (
          <Button key={r.value} small variant={reason === r.value ? "primary" : "ghost"} onClick={() => { setReason(r.value); setPage(1); }}>
            {r.label}{data ? ` (${fmt(data.counts[r.value] ?? 0)})` : ""}
          </Button>
        ))}
      </div>
      <p className="text-xs text-gray-500 mb-2">{REASONS.find((r) => r.value === reason)?.hint}</p>
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        <GeoFilter value={geo} onChange={(g) => { setGeo({ ...g, country: "NG" }); setPage(1); }} />
        <SearchInput onSearch={onSearch} placeholder="Title, address or username" />
      </div>
      <div className="flex flex-wrap gap-2 items-center mb-3 text-xs">
        <Button small variant="ghost" disabled={!picked.length || busy || (budget?.remaining ?? 0) < picked.length} onClick={recheckPicked}>
          Recheck selected ({picked.length}/25)
        </Button>
        {budget && <span className={budget.remaining ? "text-gray-500" : "text-red-600"}>{fmt(budget.remaining)} of {fmt(budget.perDay)} rechecks left today (each can cost a NIPOST lookup)</span>}
      </div>

      {error && <ErrorNote text={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          <Table head={["", "Listing", "Area", "Postcode", "Distance", "Checked", ""]}>
            {data.items.map((p: AdminPostcodeRow) => (
              <tr key={p._id}>
                <td className="py-2 pr-2"><input type="checkbox" aria-label={`Select ${p.title}`} checked={picked.includes(p._id)} onChange={() => toggle(p._id)} /></td>
                <td className="py-2 pr-3 max-w-[240px]">
                  <a href={propertyDetailsHref(p._id)} target="_blank" rel="noreferrer" className="font-semibold hover:underline block truncate">{p.title}</a>
                  <span className="text-xs text-gray-500 block truncate">{p.address} · @{p.username}</span>
                </td>
                <td className="py-2 pr-3 text-xs">{[p.place.area, p.place.subregion, p.place.region].filter(Boolean).join(", ") || "—"}</td>
                <td className="py-2 pr-3 text-xs font-mono whitespace-nowrap">
                  {p.public_code ?? "—"}{" "}
                  {p.verified ? <Badge tone="good">verified</Badge> : <Badge tone="warn">unverified</Badge>}
                  {p.confidence && <> <Badge tone={p.confidence === "low" ? "bad" : "neutral"}>{p.confidence}</Badge></>}
                  {p.source === "admin" && <> <Badge tone="brand">set by admin</Badge></>}
                </td>
                <td className="py-2 pr-3 text-xs tabular-nums">{p.distanceM !== null ? `${fmt(p.distanceM)} m` : "—"}</td>
                <td className="py-2 pr-3 text-xs whitespace-nowrap">{p.checked_at ? fmtDate(p.checked_at) : "never"}</td>
                <td className="py-2 text-right whitespace-nowrap">
                  {editing === p._id ? (
                    <span className="inline-flex gap-1 items-center">
                      <input className={`${inputCls} w-40`} placeholder="LA-11-U34-ZR-63" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Postcode" />
                      <Button small disabled={busy || !code.trim()} onClick={() => run(() => adminApi.overridePostcode(p._id, code.trim()), "Postcode set").then(() => { setEditing(null); setCode(""); })}>Save</Button>
                      <Button small variant="ghost" onClick={() => { setEditing(null); setCode(""); }}>Cancel</Button>
                    </span>
                  ) : (
                    <span className="inline-flex gap-1">
                      <Button small variant="ghost" disabled={busy || !budget?.remaining} onClick={() => run(() => adminApi.recheckPostcode(p._id), "Rechecked")}>Recheck</Button>
                      <Button small variant="ghost" disabled={busy} onClick={() => { setEditing(p._id); setCode(""); }}>Set postcode</Button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          {!data.items.length && <p className="text-sm text-gray-500 py-6 text-center">Nothing to review.</p>}
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          <p className="text-[11px] text-gray-500 mt-2">A postcode set by hand counts as verified and is kept in the audit log. Owners are not told.</p>
        </>
      )}
    </>
  );
}
