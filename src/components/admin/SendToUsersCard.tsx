"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { adminApi, adminError } from "@/services/adminApi";
import { AdminSendPreview, AdminSendReport, AdminSendRow, AdminUserRow, Paged } from "@/types/admin";
import {
  Badge, Button, Card, ErrorNote, Loading, Pager, SearchInput, Select, StatTile, Table, fmt, fmtDate, inputCls,
} from "@/components/admin/ui";
import GeoFilter from "@/components/admin/GeoFilter";
import {
  ExtraChannel, SEND_LANGS, SendForm, SendLang, emptyMessage, messageProblems, needsTypedCount, newSendId, pathProblem, sendBody,
} from "@/services/adminSendForm";

const LANG_LABEL: Record<SendLang, string> = { en: "English (required)", fr: "French (optional)", sw: "Swahili (optional)" };

const initialForm = (): SendForm => ({
  mode: "people", pickedIds: [], pasted: "", segment: {}, sendClass: "announcement", channels: [],
  message: emptyMessage(), path: "",
});

/** "Send to specific users": pick people or a segment, write en (+fr/sw), preview, confirm, send, then follow the report. */
export default function SendToUsersCard() {
  const [form, setForm] = useState<SendForm>(initialForm);
  const [picked, setPicked] = useState<Record<string, string>>({}); // id -> name, for chips
  const [lang, setLang] = useState<SendLang>("en");
  const [preview, setPreview] = useState<AdminSendPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [typed, setTyped] = useState("");
  const [sending, setSending] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  // One id per message: a second click on Send repeats the same send, so nothing goes out twice.
  const sendId = useRef(newSendId());
  const [historyKey, setHistoryKey] = useState(0);

  const update = (patch: Partial<SendForm>) => { setForm((f) => ({ ...f, ...patch })); setPreview(null); setTyped(""); };
  const problems = [...messageProblems(form.message), ...(pathProblem(form.path) ? [pathProblem(form.path)!] : [])];

  const doPreview = async () => {
    setPreviewing(true);
    try { setPreview(await adminApi.previewSend(sendBody(form, sendId.current))); }
    catch (err) { toast.error(adminError(err, "Could not preview recipients")); }
    finally { setPreviewing(false); }
  };

  const typedOk = !preview || !needsTypedCount(preview.count, preview.limits.confirmAbove) || Number(typed) === preview.count;
  const canSend = !!preview && preview.count > 0 && !problems.length && typedOk && !sending
    && preview.count <= preview.limits.perMessage && preview.count <= preview.limits.remainingToday;

  const doSend = async () => {
    if (!preview) return;
    setSending(true);
    try {
      const r = await adminApi.send(sendBody(form, sendId.current, needsTypedCount(preview.count, preview.limits.confirmAbove) ? preview.count : undefined));
      toast.success(`Accepted for ${fmt(r.accepted)} people${r.status === "pending" ? "; the rest goes out in the next few minutes" : ""}`);
      setReportId(r.sendId);
      setHistoryKey((k) => k + 1);
      // Next message, new id.
      sendId.current = newSendId();
      setForm(initialForm());
      setPicked({});
      setPreview(null);
      setTyped("");
    } catch (err) {
      toast.error(adminError(err, "Send failed"));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card title="Send to specific users" className="mb-4">
        <div className="grid lg:grid-cols-2 gap-4">
          {/* ── Who ─────────────────────────────────────────────── */}
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <Button small variant={form.mode === "people" ? "primary" : "ghost"} onClick={() => update({ mode: "people" })}>People</Button>
              <Button small variant={form.mode === "segment" ? "primary" : "ghost"} onClick={() => update({ mode: "segment" })}>Segment</Button>
            </div>

            {form.mode === "people" ? (
              <>
                <UserSearch onPick={(u) => {
                  setPicked((p) => ({ ...p, [u._id]: u.display_name }));
                  update({ pickedIds: [...new Set([...form.pickedIds, u._id])] });
                }} />
                {form.pickedIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {form.pickedIds.map((id) => (
                      <button key={id} type="button" className="text-xs" onClick={() => update({ pickedIds: form.pickedIds.filter((x) => x !== id) })}>
                        <Badge tone="brand">{picked[id] ?? id.slice(-6)} ✕</Badge>
                      </button>
                    ))}
                  </div>
                )}
                <textarea className={inputCls} rows={3} value={form.pasted} onChange={(e) => update({ pasted: e.target.value })}
                  placeholder="Or paste usernames, display names or user ids (one per line or comma-separated)" aria-label="Pasted recipients" />
              </>
            ) : (
              <>
                <GeoFilter
                  value={{ country: form.segment.country, region: form.segment.region, subregion: form.segment.subregion, area: form.segment.area }}
                  onChange={(g) => update({ segment: { ...form.segment, country: g.country, region: g.region, subregion: g.subregion, area: g.area } })}
                />
                <p className="text-[11px] text-gray-500 -mt-1">Area means people with a listing there.</p>
                <div className="flex flex-wrap gap-2">
                  <Select ariaLabel="Language" value={form.segment.language ?? ""} onChange={(v) => update({ segment: { ...form.segment, language: v as SendLang | "" } })}
                    options={[{ value: "", label: "Any language" }, { value: "en", label: "English" }, { value: "fr", label: "French" }, { value: "sw", label: "Swahili" }]} />
                  <Select ariaLabel="Role" value={form.segment.role ?? ""} onChange={(v) => update({ segment: { ...form.segment, role: v as "user" | "admin" | "" } })}
                    options={[{ value: "", label: "Any role" }, { value: "user", label: "Users" }, { value: "admin", label: "Admins" }]} />
                  <Select ariaLabel="Account type" value={form.segment.userType ?? ""} onChange={(v) => update({ segment: { ...form.segment, userType: v } })}
                    options={[{ value: "", label: "Any account type" }, { value: "individual", label: "Individual" }, { value: "agent", label: "Agent" }, { value: "company", label: "Company" }]} />
                  <input className={`${inputCls} w-36`} inputMode="numeric" placeholder="Active in last N days" value={form.segment.activeDays ?? ""}
                    onChange={(e) => update({ segment: { ...form.segment, activeDays: e.target.value.replace(/\D/g, "") } })} aria-label="Active in the last N days" />
                </div>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!!form.segment.listingOwners}
                  onChange={(e) => update({ segment: { ...form.segment, listingOwners: e.target.checked } })} /> Listing owners only</label>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={!!form.segment.savedSearchNoDevice}
                  onChange={(e) => update({ segment: { ...form.segment, savedSearchNoDevice: e.target.checked } })} /> Has saved searches but no device for push</label>
              </>
            )}

            <div className="flex flex-wrap gap-2 items-center pt-1">
              <Select ariaLabel="Class" value={form.sendClass} onChange={(v) => update({ sendClass: v as SendForm["sendClass"] })}
                options={[{ value: "announcement", label: "Announcement" }, { value: "system", label: "Service message" }]} />
              {(["push", "email"] as ExtraChannel[]).map((c) => (
                <label key={c} className="flex items-center gap-1.5 text-xs font-semibold">
                  <input type="checkbox" checked={form.channels.includes(c)}
                    onChange={(e) => update({ channels: e.target.checked ? [...form.channels, c] : form.channels.filter((x) => x !== c) })} />
                  {c === "push" ? "Push" : "Email"}
                </label>
              ))}
              <span className="text-xs text-gray-500">Inbox always</span>
            </div>
            <p className="text-[11px] text-gray-500">
              {form.sendClass === "announcement"
                ? "Announcement: people who switched announcements off get nothing; push and email reach only people who opted in."
                : "Service message: cannot be switched off. Use it only for account or service matters, not news."}
            </p>
          </div>

          {/* ── What ────────────────────────────────────────────── */}
          <div className="flex flex-col gap-2">
            <div className="flex gap-1.5">
              {SEND_LANGS.map((l) => (
                <Button key={l} small variant={lang === l ? "primary" : "ghost"} onClick={() => setLang(l)}>{l.toUpperCase()}</Button>
              ))}
            </div>
            <p className="text-[11px] text-gray-500">{LANG_LABEL[lang]}. People whose language has no text get English. Use {"{name}"} for the person&apos;s name.</p>
            <input className={inputCls} placeholder="Title" maxLength={120} value={form.message[lang].title} aria-label={`${lang} title`}
              onChange={(e) => update({ message: { ...form.message, [lang]: { ...form.message[lang], title: e.target.value } } })} />
            <textarea className={inputCls} placeholder="Message" rows={4} maxLength={500} value={form.message[lang].body} aria-label={`${lang} message`}
              onChange={(e) => update({ message: { ...form.message, [lang]: { ...form.message[lang], body: e.target.value } } })} />
            <input className={inputCls} placeholder="Link path, e.g. /explore (optional)" value={form.path} aria-label="Link path"
              onChange={(e) => update({ path: e.target.value })} />
            {problems.length > 0 && <ul className="text-xs text-amber-700 list-disc pl-4">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
          </div>
        </div>

        {/* ── Preview, confirm, send ──────────────────────────────── */}
        <div className="border-t mt-4 pt-3 flex flex-col gap-2">
          <div><Button variant="ghost" disabled={previewing || problems.length > 0} onClick={doPreview}>{previewing ? "Checking…" : "Preview recipients"}</Button></div>
          {preview && (
            <div className="text-sm">
              <p><strong>{fmt(preview.count)}</strong> people will get this
                {" · "}English {fmt(preview.byLanguage.en ?? 0)}, French {fmt(preview.byLanguage.fr ?? 0)}, Swahili {fmt(preview.byLanguage.sw ?? 0)}
                {preview.skippedSuspended > 0 && <> · {fmt(preview.skippedSuspended)} suspended left out</>}</p>
              {preview.sample.length > 0 && <p className="text-xs text-gray-600 mt-1">e.g. {preview.sample.join(", ")}</p>}
              {preview.unmatched.length > 0 && <p className="text-xs text-red-600 mt-1">No match: {preview.unmatched.join(", ")}</p>}
              {preview.ambiguous.length > 0 && (
                <p className="text-xs text-amber-700 mt-1">More than one person: {preview.ambiguous.map((a) => `${a.name} (${a.matches})`).join(", ")}. Pick them from search instead.</p>
              )}
              {preview.count > preview.limits.perMessage && <p className="text-xs text-red-600 mt-1">At most {fmt(preview.limits.perMessage)} people per message.</p>}
              {preview.count > preview.limits.remainingToday && <p className="text-xs text-red-600 mt-1">Only {fmt(preview.limits.remainingToday)} left of today&apos;s {fmt(preview.limits.perDay)}.</p>}
              {needsTypedCount(preview.count, preview.limits.confirmAbove) && (
                <label className="flex items-center gap-2 text-xs mt-2">
                  Type <strong>{preview.count}</strong> to confirm:
                  <input className={`${inputCls} w-24`} inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type the recipient count" />
                </label>
              )}
              <div className="mt-2"><Button disabled={!canSend} onClick={doSend}>{sending ? "Sending…" : `Send to ${fmt(preview.count)}`}</Button></div>
            </div>
          )}
        </div>
      </Card>

      {reportId && <SendReportCard sendId={reportId} onClose={() => setReportId(null)} />}
      <SendHistory key={historyKey} onOpen={setReportId} />
    </>
  );
}

function UserSearch({ onPick }: { onPick: (u: AdminUserRow) => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  useEffect(() => {
    if (q.length < 2) { setRows([]); return; }
    let live = true;
    adminApi.users({ q, limit: 8, status: "active" }).then((r) => live && setRows(r.items), () => live && setRows([]));
    return () => { live = false; };
  }, [q]);
  const onSearch = useCallback((v: string) => setQ(v), []);
  return (
    <div>
      <SearchInput onSearch={onSearch} placeholder="Search users by name, email or username" />
      {rows.length > 0 && (
        <ul className="mt-1 border rounded-lg divide-y text-sm max-h-48 overflow-y-auto">
          {rows.map((u) => (
            <li key={u._id}>
              <button type="button" className="w-full text-left px-3 py-1.5 hover:bg-gray-50" onClick={() => onPick(u)}>
                {u.display_name} <span className="text-xs text-gray-500">{u.primary_email ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SendReportCard({ sendId, onClose }: { sendId: string; onClose: () => void }) {
  const [r, setR] = useState<AdminSendReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setR(await adminApi.sendReport(sendId)); setError(null); }
    catch (err) { setError(adminError(err, "Could not load the report")); }
  }, [sendId]);
  useEffect(() => { load(); }, [load]);
  // Refresh while it is still going out.
  useEffect(() => {
    if (r?.status !== "pending") return;
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
  }, [r?.status, load]);

  return (
    <Card className="mb-4" title={<>Delivery report {r && <Badge tone={r.status === "done" ? "good" : r.status === "failed" ? "bad" : "warn"}>{r.status}</Badge>}</>}
      action={<div className="flex gap-2"><Button small variant="ghost" onClick={load}>Refresh</Button><Button small variant="ghost" onClick={onClose}>Close</Button></div>}>
      {error && <ErrorNote text={error} onRetry={load} />}
      {!r && !error && <Loading />}
      {r && (
        <>
          <p className="text-sm mb-3"><strong>{r.title}</strong> · {r.class} · {r.channels.join(", ")} · by {r.admin} · {fmtDate(r.createdAt, true)}</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile label="Recipients" value={fmt(r.recipients)} hint={`${fmt(r.processed)} processed`} />
            <StatTile label="In inbox" value={fmt(r.inbox)} hint={`${fmt(r.skippedBySettings)} switched off · ${fmt(r.skippedSuspended)} suspended`} />
            <StatTile label="Push sent" value={fmt(r.push.sent ?? 0)}
              hint={`${fmt(r.push.no_device ?? 0)} no device · ${fmt(r.push.held ?? 0)} held · ${fmt(r.push.off ?? 0)} off · ${fmt(r.push.failed ?? 0)} failed`}
              tone={(r.push.failed ?? 0) > (r.push.sent ?? 0) ? "warn" : undefined} />
            <StatTile label="Opened" value={fmt(r.opened)} hint={`${Math.round(r.openRate * 100)}% · email sent ${fmt(r.email.sent ?? 0)}`} />
          </div>
        </>
      )}
    </Card>
  );
}

function SendHistory({ onOpen }: { onOpen: (sendId: string) => void }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<AdminSendRow> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setData(await adminApi.sends({ page, limit: 10 })); setError(null); }
    catch (err) { setError(adminError(err, "Could not load sent messages")); }
  }, [page]);
  useEffect(() => { load(); }, [load]);
  return (
    <Card title="Sent messages" className="mb-4">
      {error && <ErrorNote text={error} onRetry={load} />}
      {!data && !error && <Loading />}
      {data && (
        <>
          <Table head={["When", "Title", "Kind", "Class", "Recipients", "Status", ""]}>
            {data.items.map((s) => (
              <tr key={s.sendId}>
                <td className="py-2 pr-3 text-xs whitespace-nowrap">{fmtDate(s.createdAt, true)}</td>
                <td className="py-2 pr-3 max-w-[240px] truncate">{s.message?.en?.title}</td>
                <td className="py-2 pr-3 text-xs">{s.kind}</td>
                <td className="py-2 pr-3 text-xs">{s.class}</td>
                <td className="py-2 pr-3 text-xs tabular-nums">{fmt(s.total)}</td>
                <td className="py-2 pr-3"><Badge tone={s.status === "done" ? "good" : s.status === "failed" ? "bad" : "warn"}>{s.status}</Badge></td>
                <td className="py-2 text-right"><Button small variant="ghost" onClick={() => onOpen(s.sendId)}>Report</Button></td>
              </tr>
            ))}
          </Table>
          {!data.items.length && <p className="text-sm text-gray-500 py-4 text-center">Nothing sent yet.</p>}
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
    </Card>
  );
}
