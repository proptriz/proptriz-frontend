/**
 * Central handling for backend requests that fail unexpectedly.
 *
 * The axios response interceptor (src/config/client.ts) asks
 * `awaitRequestFailureDecision()` what to do with a failed request. When the
 * error overlay is mounted it shows the failure and resolves with "retry" or
 * "dismiss"; the interceptor then re-runs the request or rejects as before.
 *
 * Only unexpected failures reach the overlay: no response at all (network
 * down, timeout) or a 5xx. Every 4xx (401 sign-in redirects, 403, 404, form
 * validation, the saved-search 409 limit…) stays with the calling code, as do
 * cancelled requests and requests sent with `skipErrorOverlay: true`.
 *
 * No React or axios imports here, so the logic is unit-testable.
 */

export type RequestFailureKind = "network" | "server";
export type RequestFailureDecision = "retry" | "dismiss";

export interface RequestFailure {
  kind: RequestFailureKind;
  /** Message from the backend body, when it sent a usable one. */
  serverMessage: string | null;
}

declare module "axios" {
  interface AxiosRequestConfig {
    /** Never show the error overlay for this request (background polling etc.). */
    skipErrorOverlay?: boolean;
  }
}

interface ErrorShape {
  code?: string;
  __CANCEL__?: boolean;
  config?: { skipErrorOverlay?: boolean };
  response?: { status?: number; data?: unknown };
}

/** Returns the overlay kind for an axios error, or null when callers handle it themselves. */
export function classifyRequestError(error: unknown): RequestFailure | null {
  const e = (error ?? {}) as ErrorShape;
  if (e.__CANCEL__ || e.code === "ERR_CANCELED") return null;
  if (e.config?.skipErrorOverlay) return null;

  const status = e.response?.status;
  if (!e.response || status === undefined) {
    return { kind: "network", serverMessage: null };
  }
  if (status >= 500) {
    const data = e.response.data as { message?: unknown } | undefined;
    const msg = typeof data?.message === "string" ? data.message.trim() : "";
    return { kind: "server", serverMessage: msg && msg.length <= 300 ? msg : null };
  }
  return null;
}

// ─── Pending failures ─────────────────────────────────────────────────────────

interface Pending extends RequestFailure {
  resolve: (d: RequestFailureDecision) => void;
}

type Listener = (failures: RequestFailure[]) => void;

let listener: Listener | null = null;
let pending: Pending[] = [];

const publish = () => listener?.(pending.map(({ kind, serverMessage }) => ({ kind, serverMessage })));

/** The overlay registers here; pass null on unmount. Returns an unsubscribe. */
export function setRequestFailureListener(fn: Listener | null): () => void {
  listener = fn;
  publish();
  return () => {
    if (listener === fn) {
      listener = null;
      resolveAll("dismiss"); // nobody left to answer: let callers see their errors
    }
  };
}

/**
 * Called by the interceptor. Resolves "dismiss" at once when there is no
 * overlay (server render, tests) or the error is not one the overlay handles.
 */
export function awaitRequestFailureDecision(error: unknown): Promise<RequestFailureDecision> {
  const failure = classifyRequestError(error);
  if (!failure || !listener) return Promise.resolve("dismiss");
  return new Promise((resolve) => {
    pending.push({ ...failure, resolve });
    publish();
  });
}

/** Answers every failure that is waiting: several calls often fail together. */
export function resolveAll(decision: RequestFailureDecision): void {
  const waiting = pending;
  pending = [];
  waiting.forEach((p) => p.resolve(decision));
  publish();
}
