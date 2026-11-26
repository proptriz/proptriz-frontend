"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import { adminApi, adminError } from "@/services/adminApi";
import { AdminAlertsPipeline, AdminOpsState } from "@/types/admin";
import { Badge, Button, Card, ErrorNote, Loading, RankedBars, StatTile, Table, fmt, fmtDate } from "@/components/admin/ui";

const RULE_LABEL: Record<string, string> = {
  push_failures: "Push failures", nipost_failures: "NIPOST failures", alert_backlog: "New-listing alert backlog",
  listing_burst: "Listing bursts", image_cleanup: "Image cleanup", duplicate_flags: "Duplicate flags",
};
const ruleLabel = (k: string) => (k.startsWith("job:") ? `Job ${k.slice(4)}` : RULE_LABEL[k] ?? k);

/** System page: each ops rule's state, with a 24-hour mute. */
export function OpsRulesCard() {
  const [ops, setOps] = useState<AdminOpsState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setOps(await adminApi.ops()); setError(null); }
    catch (err) { setError(adminError(err, "Could not load ops alerts")); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const mute = async (ruleKey: string) => {
    setBusy(ruleKey);
    try { await adminApi.muteOps(ruleKey); toast.success(`${ruleLabel(ruleKey)} muted for 24 hours`); load(); }
    catch (err) { toast.error(adminError(err)); }
    finally { setBusy(null); }
  };

  return (
    <Card className="mb-4" title={<>Ops alerts {ops?.criticalFiring && <Badge tone="bad">critical firing</Badge>} {ops?.stale && <Badge tone="warn">checks stale</Badge>}</>}>
      {error && <ErrorNote text={error} onRetry={load} />}
      {!ops && !error && <Loading />}
      {ops && (
        <>
          <p className={`text-xs mb-2 ${ops.stale ? "text-amber-700" : "text-gray-500"}`}>
            Last check: {ops.lastCheckAt ? fmtDate(ops.lastCheckAt, true) : "never"}
            {ops.stale && " · over 30 minutes ago. The scheduler may be down; opening this page runs the checks."}
            {" "}Admins are alerted when a rule starts, once more after 6 hours, and when it recovers.
          </p>
          <Table head={["Rule", "State", "Since", "Last alert", ""]}>
            {ops.items.map((r) => (
              <tr key={r.ruleKey}>
                <td className="py-2 pr-3">{ruleLabel(r.ruleKey)} {r.critical && <Badge tone="neutral">critical</Badge>}</td>
                <td className="py-2 pr-3">
                  <Badge tone={r.state === "firing" ? (r.critical ? "bad" : "warn") : "good"}>{r.state}</Badge>
                  {r.mutedUntil && <> <Badge tone="neutral">muted until {fmtDate(r.mutedUntil, true)}</Badge></>}
                </td>
                <td className="py-2 pr-3 text-xs whitespace-nowrap">{r.since ? fmtDate(r.since, true) : "—"}</td>
                <td className="py-2 pr-3 text-xs whitespace-nowrap">{r.lastNotifiedAt ? fmtDate(r.lastNotifiedAt, true) : "—"}</td>
                <td className="py-2 text-right">
                  {!r.mutedUntil && <Button small variant="ghost" disabled={busy === r.ruleKey} onClick={() => mute(r.ruleKey)}>Mute 24 h</Button>}
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </Card>
  );
}

/** Overview tile: red when a critical ops rule is firing. */
export function AlertsHealthTile() {
  const [ops, setOps] = useState<AdminOpsState | null>(null);
  useEffect(() => { adminApi.ops().then(setOps, () => setOps(null)); }, []);
  const firing = ops?.items.filter((i) => i.state === "firing") ?? [];
  return (
    <StatTile
      label="Alerts health"
      value={!ops ? "…" : ops.criticalFiring
        ? <span className="text-red-700">Critical</span>
        : firing.length ? <span className="text-[#b45309]">Warning</span> : <span className="text-green-700">OK</span>}
      hint={!ops ? undefined : firing.length
        ? <a href="/admin/system" className="underline">{firing.map((f) => ruleLabel(f.ruleKey)).join(", ")}</a>
        : ops.stale ? "Checks are stale" : "All checks passing"}
    />
  );
}

/** Alerts page: from saved searches to opened alerts. */
export function AlertsPipelineCard() {
  const [days, setDays] = useState<7 | 30>(7);
  const [p, setP] = useState<AdminAlertsPipeline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setP(null);
    try { setP(await adminApi.alertsPipeline(days)); setError(null); }
    catch (err) { setError(adminError(err, "Could not load the alerts pipeline")); }
  }, [days]);
  useEffect(() => { load(); }, [load]);
  const secs = (ms: number | null) => (ms === null ? "—" : ms < 60_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);

  return (
    <Card className="mb-4" title="Alerts pipeline" action={
      <div className="flex gap-1.5">
        {([7, 30] as const).map((d) => <Button key={d} small variant={days === d ? "primary" : "ghost"} onClick={() => setDays(d)}>{d} days</Button>)}
      </div>
    }>
      {error && <ErrorNote text={error} onRetry={load} />}
      {!p && !error && <Loading />}
      {p && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            <StatTile label="Active saved searches" value={fmt(p.savedSearches.active)} hint={`${fmt(p.savedSearches.total)} in all`} />
            <StatTile label="New listings matched" value={fmt(p.events.done ?? 0)}
              hint={`median ${secs(p.events.medianProcessingMs)} · ${fmt(p.events.pending ?? 0)} pending · ${fmt(p.events.failed ?? 0)} failed`}
              tone={(p.events.failed ?? 0) > 0 ? "warn" : undefined} />
            <StatTile label="New-listing alerts" value={fmt(p.newListingFunnel.alerts)} hint={`${fmt(p.events.skippedDuplicate)} skipped as near-copies`} />
            <StatTile label="Opened" value={fmt(p.newListingFunnel.opened)} hint={`${Math.round(p.newListingFunnel.openRate * 100)}% open rate`} />
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
            <Card title="New-listing funnel">
              <RankedBars data={[
                { key: "searches matched", count: p.events.matched },
                { key: "alerts created", count: p.newListingFunnel.alerts },
                { key: "push sent", count: p.newListingFunnel.pushSent },
                { key: "email sent", count: p.newListingFunnel.emailSent },
                { key: "opened", count: p.newListingFunnel.opened },
              ]} />
            </Card>
            <Card title="Push outcomes"><RankedBars data={p.push} /></Card>
            <Card title="Email outcomes"><RankedBars data={p.email} /></Card>
            <Card title="Searches per person">
              <RankedBars data={Object.entries(p.savedSearches.perUser).map(([key, count]) => ({ key: `${key} search${key === "1" ? "" : "es"}`, count }))} />
            </Card>
          </div>
          <p className="text-xs text-gray-600 mt-3">
            Enquiry alerts {fmt(p.contactAlerts)} · expiry alerts {fmt(p.expiryAlerts)}
            {" · "}&quot;want more saved searches&quot; {fmt(p.featureInterest.more_saved_searches ?? 0)}
            {" · "}admin messages {Object.entries(p.adminSends).map(([k, v]) => `${k} ${fmt(v.sends)} (${fmt(v.recipients)} people)`).join(", ") || "none"}
          </p>
        </>
      )}
    </Card>
  );
}
