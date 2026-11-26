import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import axiosClient from "@/config/client";
import {
  awaitRequestFailureDecision,
  classifyRequestError,
  resolveAll,
  setRequestFailureListener,
  RequestFailure,
} from "@/lib/requestErrors";
import { formatUnreadBadge, MENU_ITEMS } from "@/constants/menu";

const httpError = (status: number, data?: unknown, config: object = {}) => ({
  config,
  response: { status, data },
});

describe("classifyRequestError", () => {
  it("treats a missing response (network down, timeout) as a network failure", () => {
    expect(classifyRequestError({ code: "ERR_NETWORK", config: {} })).toEqual({ kind: "network", serverMessage: null });
    expect(classifyRequestError({ code: "ECONNABORTED", config: {} })?.kind).toBe("network");
  });

  it("treats 5xx as a server failure and keeps a short backend message", () => {
    expect(classifyRequestError(httpError(500, { message: "Database unavailable" }))).toEqual({
      kind: "server",
      serverMessage: "Database unavailable",
    });
    expect(classifyRequestError(httpError(503, "<html>…</html>"))).toEqual({ kind: "server", serverMessage: null });
  });

  it.each([400, 401, 403, 404, 409, 422, 429])("leaves %i to the calling code", (status) => {
    expect(classifyRequestError(httpError(status, { message: "x" }))).toBeNull();
  });

  it("ignores cancelled requests and opted-out requests", () => {
    expect(classifyRequestError({ code: "ERR_CANCELED" })).toBeNull();
    expect(classifyRequestError({ __CANCEL__: true })).toBeNull();
    expect(classifyRequestError({ code: "ERR_NETWORK", config: { skipErrorOverlay: true } })).toBeNull();
    expect(classifyRequestError(httpError(500, {}, { skipErrorOverlay: true }))).toBeNull();
  });
});

describe("awaitRequestFailureDecision", () => {
  afterEach(() => setRequestFailureListener(null));

  it("dismisses at once when no overlay is mounted", async () => {
    await expect(awaitRequestFailureDecision({ code: "ERR_NETWORK", config: {} })).resolves.toBe("dismiss");
  });

  it("dismisses at once for expected errors even with an overlay", async () => {
    const seen: RequestFailure[][] = [];
    const off = setRequestFailureListener((f) => seen.push(f));
    await expect(awaitRequestFailureDecision(httpError(409))).resolves.toBe("dismiss");
    expect(seen.every((f) => f.length === 0)).toBe(true);
    off();
  });

  it("waits for the overlay and answers every pending failure together", async () => {
    let shown: RequestFailure[] = [];
    const off = setRequestFailureListener((f) => { shown = f; });
    const a = awaitRequestFailureDecision({ code: "ERR_NETWORK", config: {} });
    const b = awaitRequestFailureDecision(httpError(502, { message: "Bad gateway" }));
    expect(shown.map((f) => f.kind)).toEqual(["network", "server"]);
    resolveAll("retry");
    await expect(a).resolves.toBe("retry");
    await expect(b).resolves.toBe("retry");
    expect(shown).toEqual([]);
    off();
  });

  it("dismisses waiting failures when the overlay unmounts", async () => {
    const off = setRequestFailureListener(() => {});
    const p = awaitRequestFailureDecision({ code: "ERR_NETWORK", config: {} });
    off();
    await expect(p).resolves.toBe("dismiss");
  });
});

describe("axiosClient interceptor", () => {
  const original = axiosClient.defaults.adapter;
  const g = globalThis as { window?: unknown };
  const hadWindow = "window" in g;

  beforeAll(() => { if (!hadWindow) g.window = globalThis; });
  afterAll(() => { if (!hadWindow) delete g.window; });
  afterEach(() => {
    axiosClient.defaults.adapter = original;
    setRequestFailureListener(null);
  });

  /** Adapter that answers with the given statuses in turn (0 = network error). */
  const scripted = (statuses: number[]) => {
    const calls: string[] = [];
    const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
      calls.push(config.url ?? "");
      const status = statuses.shift() ?? 200;
      if (status === 0) {
        throw Object.assign(new Error("Network Error"), { code: "ERR_NETWORK", config, isAxiosError: true });
      }
      const response = { data: { ok: status < 400 }, status, statusText: "", headers: {}, config };
      if (status >= 400) {
        throw Object.assign(new Error(`HTTP ${status}`), { config, response, isAxiosError: true });
      }
      return response;
    };
    return { adapter, calls };
  };

  it("re-sends the failed request on Retry and returns its result to the caller", async () => {
    const { adapter, calls } = scripted([0, 200]);
    axiosClient.defaults.adapter = adapter;
    setRequestFailureListener((f) => { if (f.length) setTimeout(() => resolveAll("retry"), 0); });
    const res = await axiosClient.get("/properties");
    expect(res.data).toEqual({ ok: true });
    expect(calls).toEqual(["/properties", "/properties"]);
  });

  it("rejects with the original error on Dismiss", async () => {
    const { adapter, calls } = scripted([500]);
    axiosClient.defaults.adapter = adapter;
    setRequestFailureListener((f) => { if (f.length) setTimeout(() => resolveAll("dismiss"), 0); });
    await expect(axiosClient.get("/x")).rejects.toMatchObject({ response: { status: 500 } });
    expect(calls).toHaveLength(1);
  });

  it("never shows the overlay for a 409 (saved-search limit)", async () => {
    const { adapter } = scripted([409]);
    axiosClient.defaults.adapter = adapter;
    const listener = jest.fn();
    setRequestFailureListener(listener);
    await expect(axiosClient.post("/saved-searches", {})).rejects.toMatchObject({ response: { status: 409 } });
    expect(listener.mock.calls.every(([f]) => f.length === 0)).toBe(true);
  });
});

describe("menu constants", () => {
  it("formats the unread badge", () => {
    expect(formatUnreadBadge(0)).toBeNull();
    expect(formatUnreadBadge(7)).toBe("7");
    expect(formatUnreadBadge(150)).toBe("99+");
  });

  it("has Home, one Alerts entry with the badge, and unique links", () => {
    expect(MENU_ITEMS[0]).toMatchObject({ labelKey: "menu_home", link: "/" });
    expect(MENU_ITEMS.filter((i) => i.showUnreadBadge).map((i) => i.link)).toEqual(["/notifications"]);
    expect(new Set(MENU_ITEMS.map((i) => i.link)).size).toBe(MENU_ITEMS.length);
  });
});
