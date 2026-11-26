// Shapes returned by /api/v1/admin/*

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export type CountMap = Record<string, number>;

export interface AdminOverview {
  generatedAt: string;
  /** The geography the numbers are limited to, or null for everywhere. */
  geo?: Record<string, string> | null;
  users: {
    total: number; new7d: number; new30d: number; active7d: number; active30d: number;
    admins: number; suspended: number; onboardingCompleted: number;
  };
  properties: {
    total: number; new7d: number; new30d: number; byStatus: CountMap; available: number;
    expiringIn7d: number; staleAvailable: number;
  };
  reviews: { total: number; new30d: number; averageRating: number | null };
  contacts: { total: number; new30d: number; byChannel: CountMap };
  landmarks: { total: number };
  engagement: { liveDevices: number; pushOptIn: number; emailOptIn: number; alerts30d: number };
}

export type SeriesMetric = "users" | "logins" | "properties" | "reviews" | "contacts" | "alerts";

export interface AdminTimeseries {
  metric: SeriesMetric;
  days: number;
  /** False when a geography was asked for but this metric is not split by place. */
  geoApplied?: boolean;
  total: number;
  points: { date: string; count: number }[];
}

export interface AdminBreakdowns {
  properties: {
    category: CountMap; listedFor: CountMap; currency: CountMap; country: CountMap;
    topRegions: { region: string; count: number }[]; status: CountMap;
  };
  users: { authProvider: CountMap; userType: CountMap; devicePlatform: CountMap };
}

export interface AdminLeaderboards {
  topListers: {
    userId: string; username: string; listings: number; available: number;
    user?: { _id: string; display_name: string; primary_email?: string; status?: string };
  }[];
  mostContacted: {
    propertyId: string; contacts: number;
    property?: { _id: string; title: string; slug: string; username: string; status: string; price: number; currency: string };
  }[];
  topRated: { _id: string; title: string; slug: string; username: string; average_rating: number; review_count: number; status: string }[];
}

export interface AdminNotificationStats {
  days: number; total: number; opened: number; openRate: number;
  byType: CountMap; push: CountMap; email: CountMap; openedVia: CountMap;
}

export interface AdminJob {
  name: string; description: string; everyMinutes: number;
  lastStartedAt: string | null; lastFinishedAt: string | null;
  lastStatus: "running" | "ok" | "failed" | "never";
  lastResult: Record<string, unknown> | null; lastError: string | null; overdue: boolean;
}

export interface AdminSystem {
  jobs: { healthy: boolean; items: AdminJob[] };
  /** When the scheduler tick last ran (Cloudflare, the lazy sweep or "Run all due now"). */
  lastTickAt?: string | null;
  /** No tick for 15 minutes. */
  tickStale?: boolean;
  postcode: {
    nigeriaListings: number; withPostcode: number; verified: number;
    usage14d: { day: string; kind: string; upstream: number; cacheHits: number; staleServed: number; failures: number }[];
  };
}

export interface AdminUserRow {
  _id: string;
  display_name: string;
  primary_email?: string | null;
  avatar?: string | null;
  role: "user" | "admin";
  status?: "active" | "suspended";
  suspended_reason?: string | null;
  suspended_at?: string | null;
  last_login_at?: string | null;
  createdAt: string;
  providers: string[];
  username: string | null;
  listings: number;
}

export interface AdminPropertyRow {
  _id: string; title: string; slug: string; banner?: string; address: string;
  price: number; currency: string; listed_for: string; category: string; status: string;
  country?: string; place?: { region?: string; subregion?: string };
  user: string; username: string; expired_by: string;
  average_rating: number; review_count: number; createdAt: string;
}

export interface AdminUserDetail {
  user: Omit<AdminUserRow, "providers" | "username" | "listings">;
  settings: { user_type?: string; brand?: string; email?: string; phone?: string; whatsapp?: string } | null;
  identities: { provider: string; username?: string; email?: string; email_verified?: boolean; createdAt: string }[];
  alertSettings: { emailEnabled: boolean; pushEnabled: boolean; whatsappEnabled: boolean; language: string; timezone: string } | null;
  devices: { platform: string; lastSeenAt: string; appVersion?: string }[];
  listingsByStatus: CountMap;
  recentListings: AdminPropertyRow[];
  reviewsSent: number;
  contactsMade: number;
  history: AdminAuditRow[];
}

export interface AdminReviewRow {
  _id: string; rating: number; comment: string; image?: string; reply_count: number; createdAt: string;
  sender?: { _id: string; display_name: string; primary_email?: string; status?: string } | null;
  property?: { _id: string; title: string; slug: string; username: string } | null;
}

export interface AdminLandmarkRow {
  _id: string; name: string; category: string; verifiedCount: number; createdAt: string;
  map_location: { coordinates: [number, number] };
  createdBy?: { _id: string; display_name: string } | null;
}

export interface AdminAuditRow {
  _id: string; admin: string; admin_name: string; action: string;
  target_type: string; target_id?: string; details?: Record<string, unknown>; createdAt: string;
}

export interface AdminTickSummary {
  startedAt: string;
  durationMs: number;
  budgetMs: number;
  jobs: { name: string; status: "ok" | "failed" | "timeout" | "skipped"; reason?: string; error?: string; durationMs?: number }[];
}

export interface AdminGeoOptions {
  parent: Record<string, string>;
  level: "country" | "region" | "subregion" | "area";
  options: { value: string; label: string; count: number }[];
}

/** Result of accepting a send (custom alert, broadcast, or one-user notify). */
export interface AdminSendResult {
  sendId: string;
  accepted: number;
  status: "pending" | "done" | "failed";
}

export interface AdminSendPreview {
  count: number;
  sample: string[];
  unmatched: string[];
  ambiguous: { name: string; matches: number }[];
  skippedSuspended: number;
  byLanguage: Record<string, number>;
  limits: { perMessage: number; perDay: number; confirmAbove: number; remainingToday: number };
}

export interface AdminSendRow {
  _id: string;
  sendId: string;
  kind: "send" | "broadcast" | "single";
  class: "announcement" | "system";
  channels: string[];
  message: { en: { title: string; body: string } };
  adminName: string;
  total: number;
  cursor: number;
  status: "pending" | "done" | "failed";
  createdAt: string;
}

export interface AdminSendReport {
  sendId: string;
  kind: string;
  class: string;
  channels: string[];
  title: string;
  admin: string;
  status: "pending" | "done" | "failed";
  createdAt: string;
  finishedAt: string | null;
  recipients: number;
  processed: number;
  inbox: number;
  push: Record<string, number>;
  email: Record<string, number>;
  opened: number;
  openRate: number;
  skippedBySettings: number;
  skippedSuspended: number;
  failed: number;
}

export type AdminFlagKind = "duplicate" | "postcode" | "mismatch" | "price_outlier";

export interface AdminFlagListing {
  _id: string; title: string; banner: string; price: number; currency: string; listed_for: string;
  period: string | null; category: string; status: string; user: string | null; username: string; createdAt: string;
}

export interface AdminListingFlag {
  _id: string;
  kind: AdminFlagKind;
  status: "open" | "dismissed" | "actioned";
  score: number;
  createdAt: string;
  note: string | null;
  distanceM: number | null;
  signals: Record<string, unknown>;
  property: AdminFlagListing | null;
  otherProperty: AdminFlagListing | null;
}

export type PostcodeReason = "unverified" | "low_confidence" | "not_found" | "never_checked";

export interface AdminPostcodeRow {
  _id: string; title: string; address: string; username: string; user: string | null; status: string;
  place: { region: string | null; subregion: string | null; area: string | null };
  public_code: string | null; confidence: "high" | "medium" | "low" | null; distanceM: number | null;
  verified: boolean; source: "nipost" | "admin" | null; checked_at: string | null; createdAt: string;
}

export interface AdminPostcodeReview extends Paged<AdminPostcodeRow> {
  reason: PostcodeReason;
  counts: Record<PostcodeReason, number>;
}

export interface AdminRecheckBudget { used: number; perDay: number; remaining: number }

export interface AdminSupplyGap {
  locationKey: string; label: string; people: number; searches: number; supply: number; gap: number;
}

export interface AdminOpsRule {
  ruleKey: string;
  state: "firing" | "ok";
  since: string | null;
  lastNotifiedAt: string | null;
  mutedUntil: string | null;
  critical: boolean;
  details: Record<string, unknown> | null;
}

export interface AdminOpsState {
  lastCheckAt: string | null;
  stale: boolean;
  criticalFiring: boolean;
  items: AdminOpsRule[];
}

export interface AdminAlertsPipeline {
  days: number;
  savedSearches: { total: number; active: number; byFrequency: Record<string, number>; perUser: Record<string, number> };
  events: { pending: number; done: number; failed: number; medianProcessingMs: number | null; matched: number; alerted: number; skippedDuplicate: number };
  newListingFunnel: { alerts: number; pushSent: number; emailSent: number; opened: number; openRate: number; openedVia: Record<string, number> };
  push: Record<string, number>;
  email: Record<string, number>;
  contactAlerts: number;
  expiryAlerts: number;
  featureInterest: Record<string, number>;
  adminSends: Record<string, { sends: number; recipients: number }>;
}
