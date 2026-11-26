// Admin "Send to specific users": plain helpers for the form (no React), so they
// can be unit-tested. The server checks everything again.

export type SendLang = "en" | "fr" | "sw";
export const SEND_LANGS: SendLang[] = ["en", "fr", "sw"];
export type SendClass = "announcement" | "system";
export type ExtraChannel = "push" | "email";

export interface SegmentForm {
  language?: SendLang | "";
  country?: string;
  region?: string;
  subregion?: string;
  area?: string;
  userType?: string;
  role?: "user" | "admin" | "";
  activeDays?: string;
  listingOwners?: boolean;
  savedSearchNoDevice?: boolean;
}

export interface SendForm {
  mode: "people" | "segment";
  /** Picked from search, by id. */
  pickedIds: string[];
  /** Pasted usernames, display names or ids, one per line or comma-separated. */
  pasted: string;
  segment: SegmentForm;
  sendClass: SendClass;
  channels: ExtraChannel[];
  message: Record<SendLang, { title: string; body: string }>;
  path: string;
}

export const emptyMessage = (): SendForm["message"] => ({
  en: { title: "", body: "" }, fr: { title: "", body: "" }, sw: { title: "", body: "" },
});

/** A new id per send: the server treats a repeat with the same id as the same send. */
export const newSendId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `send-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Pasted text split into user ids and names. */
export function splitPasted(text: string): { ids: string[]; names: string[] } {
  const parts = [...new Set(text.split(/[\n,;]+/).map((s) => s.trim().replace(/^@/, "")).filter(Boolean))];
  return { ids: parts.filter((p) => OBJECT_ID.test(p)), names: parts.filter((p) => !OBJECT_ID.test(p)) };
}

/** The `recipients` part of the request body. */
export function recipientsBody(f: SendForm) {
  if (f.mode === "segment") {
    const s = f.segment;
    const seg: Record<string, unknown> = {};
    if (s.language) seg.language = s.language;
    if (s.country) {
      seg.country = s.country;
      if (s.region) { seg.region = s.region; if (s.subregion) { seg.subregion = s.subregion; if (s.area) seg.area = s.area; } }
    }
    if (s.userType) seg.userType = s.userType;
    if (s.role) seg.role = s.role;
    const days = Number(s.activeDays);
    if (s.activeDays && Number.isFinite(days) && days > 0) seg.activeDays = days;
    if (s.listingOwners) seg.listingOwners = true;
    if (s.savedSearchNoDevice) seg.savedSearchNoDevice = true;
    return { segment: seg };
  }
  const { ids, names } = splitPasted(f.pasted);
  return { userIds: [...new Set([...f.pickedIds, ...ids])], names };
}

/** Languages with something typed; English must be complete, others complete or empty. */
export function messageProblems(m: SendForm["message"]): string[] {
  const out: string[] = [];
  for (const l of SEND_LANGS) {
    const t = m[l].title.trim();
    const b = m[l].body.trim();
    if (l === "en" && (!t || !b)) out.push("English title and message are required");
    else if (l !== "en" && (t || b) && !(t && b)) out.push(`${l.toUpperCase()}: fill in both title and message, or leave both empty`);
    if (t.length > 120) out.push(`${l.toUpperCase()}: title is too long (max 120)`);
    if (b.length > 500) out.push(`${l.toUpperCase()}: message is too long (max 500)`);
  }
  return out;
}

export const pathProblem = (path: string): string | null =>
  !path.trim() || (path.startsWith("/") && !path.startsWith("//")) ? null : "Link must be a path on this site, e.g. /explore";

/** The full request body for preview and send. Empty fr/sw are left out (people get English). */
export function sendBody(f: SendForm, sendId: string, confirmCount?: number) {
  const message: Record<string, { title: string; body: string }> = {};
  for (const l of SEND_LANGS) {
    const t = f.message[l].title.trim();
    const b = f.message[l].body.trim();
    if (t && b) message[l] = { title: t, body: b };
  }
  return {
    sendId,
    recipients: recipientsBody(f),
    class: f.sendClass,
    channels: ["inbox", ...f.channels],
    message,
    ...(f.path.trim() ? { path: f.path.trim() } : {}),
    ...(confirmCount !== undefined ? { confirmCount } : {}),
  };
}

/** Above this many recipients the admin types the count to confirm (the server's limit). */
export const needsTypedCount = (count: number, confirmAbove: number) => count > confirmAbove;
