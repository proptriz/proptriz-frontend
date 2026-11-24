// Admin dashboard API (/api/v1/admin). The server checks the admin role on every call.
import axiosClient from "@/config/client";
import {
  AdminAuditRow, AdminBreakdowns, AdminLandmarkRow, AdminLeaderboards, AdminNotificationStats,
  AdminOverview, AdminPropertyRow, AdminReviewRow, AdminSystem, AdminTimeseries, AdminUserDetail,
  AdminUserRow, Paged, SeriesMetric,
  AdminTickSummary,
  AdminGeoOptions,
  AdminSendPreview, AdminSendReport, AdminSendResult, AdminSendRow,
  AdminListingFlag,
  AdminPostcodeReview, AdminRecheckBudget, AdminSupplyGap,
  AdminOpsState, AdminAlertsPipeline,
} from "@/types/admin";

type Query = Record<string, string | number | boolean | undefined>;

/** Drops empty values so they are not sent as `?q=`. */
const clean = (q: Query = {}) =>
  Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined && v !== ""));

const get = <T,>(url: string, params?: Query) =>
  axiosClient.get<T>(url, { params: clean(params), timeout: 20000 }).then((r) => r.data);

export const adminApi = {
  // Stats
  // `geo`: optional ?country=&region=&subregion=&area= (see services/adminGeo.ts)
  overview: (geo: Query = {}) => get<AdminOverview>("/admin/stats/overview", geo),
  timeseries: (metric: SeriesMetric, days = 30, geo: Query = {}) => get<AdminTimeseries>("/admin/stats/timeseries", { ...geo, metric, days }),
  breakdowns: (geo: Query = {}) => get<AdminBreakdowns>("/admin/stats/breakdowns", geo),
  /** The next geography level below `parent`, with listing counts. */
  geoOptions: (parent: Query) => get<AdminGeoOptions>("/admin/geo/options", parent),
  leaderboards: (limit = 10) => get<AdminLeaderboards>("/admin/stats/leaderboards", { limit }),
  notificationStats: (days = 30) => get<AdminNotificationStats>("/admin/stats/notifications", { days }),
  system: () => get<AdminSystem>("/admin/system"),

  // Users
  users: (q: Query) => get<Paged<AdminUserRow>>("/admin/users", q),
  user: (id: string) => get<AdminUserDetail>(`/admin/users/${id}`),
  setRole: (id: string, role: "admin" | "user") =>
    axiosClient.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data),
  suspend: (id: string, reason: string, hideListings: boolean) =>
    axiosClient.post(`/admin/users/${id}/suspend`, { reason, hideListings }).then((r) => r.data),
  unsuspend: (id: string) => axiosClient.post(`/admin/users/${id}/unsuspend`).then((r) => r.data),
  notifyUser: (id: string, msg: { title: string; body: string; path?: string }) =>
    axiosClient.post<AdminSendResult>(`/admin/users/${id}/notify`, msg).then((r) => r.data),

  // Properties
  properties: (q: Query) => get<Paged<AdminPropertyRow>>("/admin/properties", q),
  setPropertyStatus: (id: string, status: string) =>
    axiosClient.patch(`/admin/properties/${id}/status`, { status }).then((r) => r.data),
  deleteProperty: (id: string, reason: string) =>
    axiosClient.delete(`/admin/properties/${id}`, { data: { reason } }).then((r) => r.data),
  expireStale: () => axiosClient.post<{ expired: number }>("/admin/properties/expire-stale").then((r) => r.data),

  // Moderation
  reviews: (q: Query) => get<Paged<AdminReviewRow>>("/admin/reviews", q),
  deleteReview: (id: string, reason: string) =>
    axiosClient.delete(`/admin/reviews/${id}`, { data: { reason } }).then((r) => r.data),
  landmarks: (q: Query) => get<Paged<AdminLandmarkRow>>("/admin/landmarks", q),
  deleteLandmark: (id: string) => axiosClient.delete(`/admin/landmarks/${id}`).then((r) => r.data),

  // Notifications, jobs, audit
  /** Everyone active. An announcement unless serviceMessage is ticked and confirm is "SERVICE MESSAGE". */
  broadcast: (msg: { title: string; body: string; path?: string; sendId?: string; serviceMessage?: boolean; confirm?: string }) =>
    axiosClient.post<AdminSendResult>("/admin/notifications/broadcast", msg, { timeout: 60000 }).then((r) => r.data),
  // Custom alerts to chosen users (body built by services/adminSendForm.ts)
  previewSend: (body: object) =>
    axiosClient.post<AdminSendPreview>("/admin/notifications/preview", body, { timeout: 30000 }).then((r) => r.data),
  send: (body: object) =>
    axiosClient.post<AdminSendResult>("/admin/notifications/send", body, { timeout: 60000 }).then((r) => r.data),
  sends: (q: Query) => get<Paged<AdminSendRow>>("/admin/notifications/sends", q),
  // Review queue (possible duplicates; postcode, mismatch and price flags later)
  listingFlags: (q: Query) => get<Paged<AdminListingFlag>>("/admin/listing-flags", q),
  hideDuplicate: (id: string, reason?: string) =>
    axiosClient.post(`/admin/listing-flags/${id}/hide`, { reason }).then((r) => r.data),
  keepDuplicate: (id: string, note?: string) =>
    axiosClient.post(`/admin/listing-flags/${id}/keep`, { note }).then((r) => r.data),
  dismissFlag: (id: string, note?: string) =>
    axiosClient.post(`/admin/listing-flags/${id}/dismiss`, { note }).then((r) => r.data),
  // Postcode review (Nigerian listings)
  postcodeReview: (q: Query) => get<AdminPostcodeReview>("/admin/postcode/review", q),
  recheckBudget: () => get<AdminRecheckBudget>("/admin/postcode/recheck-budget"),
  recheckPostcode: (id: string) =>
    axiosClient.post(`/admin/properties/${id}/postcode/recheck`, undefined, { timeout: 30000 }).then((r) => r.data),
  recheckPostcodes: (ids: string[]) =>
    axiosClient.post<{ results: { id: string; ok: boolean; error?: string }[]; remaining: number }>("/admin/properties/postcode/recheck", { ids }, { timeout: 60000 }).then((r) => r.data),
  overridePostcode: (id: string, code: string) =>
    axiosClient.patch(`/admin/properties/${id}/postcode`, { code }).then((r) => r.data),
  supplyGaps: () => get<{ generatedAt: string; items: AdminSupplyGap[] }>("/admin/stats/supply-gaps"),
  // Ops alerts and the alerts pipeline
  ops: () => get<AdminOpsState>("/admin/ops"),
  muteOps: (ruleKey: string) => axiosClient.post(`/admin/ops/${encodeURIComponent(ruleKey)}/mute`).then((r) => r.data),
  alertsPipeline: (days: 7 | 30, geo: Query = {}) => get<AdminAlertsPipeline>("/admin/stats/alerts-pipeline", { ...geo, days }),
  sendReport: (sendId: string) => get<AdminSendReport>(`/admin/notifications/sends/${encodeURIComponent(sendId)}`),
  runJob: (name: string) => axiosClient.post(`/admin/jobs/${name}/run`, undefined, { timeout: 60000 }).then((r) => r.data),
  /** Runs every job that is due now, like the scheduler does. */
  runDueJobs: () => axiosClient.post<AdminTickSummary>("/admin/jobs/tick", undefined, { timeout: 60000 }).then((r) => r.data),
  audit: (q: Query) => get<Paged<AdminAuditRow>>("/admin/audit", q),
};

/** The server's message for a failed call, or a fallback. */
export function adminError(err: unknown, fallback = "Something went wrong"): string {
  const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return typeof msg === "string" && msg ? msg : fallback;
}
