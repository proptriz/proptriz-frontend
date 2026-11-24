"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { adminApi, adminError } from "@/services/adminApi";
import { AdminFlagKind, AdminFlagListing, AdminListingFlag, Paged } from "@/types/admin";
import {
  Badge, Button, Card, ConfirmDialog, ErrorNote, Loading, PageTitle, Pager, Select, fmt, fmtDate, label, statusTone,
} from "@/components/admin/ui";

const TABS: { kind: AdminFlagKind; label: string }[] = [
  { kind: "duplicate", label: "Possible duplicates" },
];

const SIGNAL_TEXT: Record<string, (v: unknown) => string | null> = {
  reason: (v) => (v === "photo" ? "same photos" : v === "same_owner" ? "same owner reposted" : v === "location" ? "same place" : null),
  photo: (v) => (v === "exact" ? "identical photo" : v === "near" ? "near-identical photo" : null),
  sameOwner: (v) => (v ? "same owner" : null),
  samePostcodeUnit: (v) => (v ? "same full postcode" : null),
  priceClose: (v) => (v ? "similar price" : null),
  titleSimilarity: (v) => (typeof v === "number" && v >= 0.6 ? `similar title (${Math.round(v * 100)}%)` : null),
};

const signalList = (s: Record<string, unknown>) =>
  Object.entries(s).map(([k, v]) => SIGNAL_TEXT[k]?.(v)).filter(Boolean) as string[];

function ListingCard({ l, tag }: { l: AdminFlagListing | null; tag: string }) {
  if (!l) return <div className="flex-1 rounded-xl border border-dashed p-3 text-xs text-gray-500">Listing deleted</div>;
  return (
    <div className="flex-1 min-w-0 rounded-xl border border-gray-200 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">{tag}</p>
      {l.banner
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={l.banner} alt="" className="w-full h-32 object-cover rounded-lg mb-2" />
        : <div className="w-full h-32 rounded-lg mb-2 bg-gray-100 grid place-items-center text-xs text-gray-400">No photo</div>}
      <a href={`/property/details/${l._id}`} target="_blank" rel="noreferrer" className="font-semibold hover:underline block truncate">{l.title}</a>
      <p className="text-xs text-gray-600 tabular-nums">{l.currency} {fmt(l.price)}{l.period ? ` / ${l.period}` : ""} · {label(l.category)} · {l.listed_for}</p>
      <p className="text-xs text-gray-600 mt-1">
        <a href={`/admin/users?id=${l.user}`} className="hover:underline">@{l.username}</a> · listed {fmtDate(l.createdAt)}{" "}
        <Badge tone={statusTone(l.status)}>{l.status}</Badge>
      </p>
    </div>
  );
}

export default function AdminReviewPage() {
  const [kind, setKind] = useState<AdminFlagKind>("duplicate");
  const [status, setStatus] = useState("open");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminListingFlag> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toHide, setToHide] = useState<AdminListingFlag | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try { setData(await adminApi.listingFlags({ kind, status, page, limit: 10 })); }
    catch (err) { setError(adminError(err, "Could not load the review queue")); }
  }, [kind, status, page]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); toast.success(done); setToHide(null); load(); }
    catch (err) { toast.error(adminError(err)); }
    finally { setBusy(false); }
  };

  return (
    <>
      <PageTitle action={<Button small variant="ghost" onClick={load}>Refresh</Button>}>Review</PageTitle>
      <div className="flex flex-wrap gap-2 mb-3 items-center">
        {TABS.map((tab) => (
          <Button key={tab.kind} small variant={kind === tab.kind ? "primary" : "ghost"} onClick={() => { setKind(tab.kind); setPage(1); }}>
            {tab.label}
          </Button>
        ))}
        <Select ariaLabel="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={[{ value: "open", label: "Open" }, { value: "actioned", label: "Hidden" }, { value: "dismissed", label: "Kept / dismissed" }]} />
      </div>
      <p className="text-xs text-gray-500 mb-3">
        Flags never act on their own. Agents often list several units in one building: keep both when they are different units.
      </p>

      {error && <ErrorNote text={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && (
        <div className="flex flex-col gap-3">
          {data.items.map((f) => (
            <Card key={f._id} title={<>
              {f.distanceM !== null ? `${fmt(f.distanceM)} m apart` : "Different areas"}{" "}
              {signalList(f.signals).map((s) => <Badge key={s} tone="warn">{s}</Badge>)}
            </>} action={<span className="text-xs text-gray-500">flagged {fmtDate(f.createdAt, true)}</span>}>
              <div className="flex flex-col sm:flex-row gap-3">
                <ListingCard l={f.property} tag="Newer" />
                <ListingCard l={f.otherProperty} tag="Older" />
              </div>
              {f.note && <p className="text-xs text-gray-500 mt-2">Note: {f.note}</p>}
              {f.status === "open" && (
                <div className="flex flex-wrap gap-2 mt-3 items-center">
                  <Button small variant="danger" disabled={busy} onClick={() => setToHide(f)}>Hide newer</Button>
                  <Button small variant="ghost" disabled={busy} onClick={() => act(() => adminApi.keepDuplicate(f._id), "Kept both; this pair will not be flagged again")}>Keep both</Button>
                  <Link href="/admin/notifications" className="text-xs font-semibold text-[#164e66] hover:underline">Message the owners</Link>
                </div>
              )}
            </Card>
          ))}
          {!data.items.length && <p className="text-sm text-gray-500 py-6 text-center">Nothing to review.</p>}
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </div>
      )}

      <ConfirmDialog
        open={!!toHide}
        title="Hide the newer listing?"
        message={<>“{toHide?.property?.title}” is set to Unavailable and its owner is told why. Nothing is deleted.</>}
        confirmLabel="Hide newer"
        danger
        reasonLabel="Reason (sent to the owner and kept in the audit log)"
        busy={busy}
        onCancel={() => setToHide(null)}
        onConfirm={(reason) => toHide && act(() => adminApi.hideDuplicate(toHide._id, reason || undefined), "Hidden and the owner was told")}
      />
    </>
  );
}
