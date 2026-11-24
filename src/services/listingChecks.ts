// Checks around publishing a listing: the owner's own near-identical listing
// (a soft warning) and the daily limit. Plain helpers, unit-tested.
import axiosClient from "@/config/client";

export interface DuplicateCandidate {
  id: string;
  title: string;
  banner: string;
  status: string;
  expired_by: string | null;
  signals: { distanceM: number | null; samePostcodeUnit: boolean; priceClose: boolean };
}

/** What the server compares. Coordinates are [lat, lng] in the form. */
export function duplicateDraft(f: {
  title: string; category: string; listedFor: string; currency: string; renewPeriod?: string;
  price: string; coordinates: [number, number]; postcodeInput?: string;
}) {
  return {
    title: f.title,
    category: f.category,
    listed_for: f.listedFor,
    currency: f.currency,
    ...(f.listedFor === "rent" && f.renewPeriod ? { period: f.renewPeriod.toLowerCase() } : {}),
    price: f.price,
    latitude: f.coordinates[0],
    longitude: f.coordinates[1],
    ...(f.postcodeInput?.trim() ? { postcode_input: f.postcodeInput.trim() } : {}),
  };
}

/** The caller's own similar listings; empty when the check fails (it never blocks publishing). */
export async function checkDuplicates(draft: ReturnType<typeof duplicateDraft>): Promise<DuplicateCandidate[]> {
  try {
    const { data } = await axiosClient.post<{ candidates: DuplicateCandidate[] }>("/property/duplicate-check", draft);
    return Array.isArray(data?.candidates) ? data.candidates : [];
  } catch {
    return [];
  }
}

const response = (err: unknown) =>
  (err as { response?: { status?: number; data?: { code?: string; candidates?: DuplicateCandidate[] } } })?.response;

/** 409 from create: the server found a similar listing; its candidates come with it. */
export const duplicateCandidatesFromError = (err: unknown): DuplicateCandidate[] | null => {
  const r = response(err);
  return r?.status === 409 && r.data?.code === "duplicate_suspected" ? r.data.candidates ?? [] : null;
};

/** 429 from create: too many new listings in 24 hours. */
export const isListingLimitError = (err: unknown): boolean => {
  const r = response(err);
  return r?.status === 429 && r.data?.code === "listing_limit";
};
