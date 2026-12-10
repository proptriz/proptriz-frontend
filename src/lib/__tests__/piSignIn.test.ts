import {
  appHandoffUrl,
  APP_STATE_PREFIX,
  buildPiAuthorizeUrl,
  classifyPiError,
  isAppState,
  isPiBrowserUserAgent,
  isPiSignInConfigured,
  makeState,
  parsePiCallback,
  piRedirectUri,
  piSignInClientId,
  safeReturnPath,
  stateMatches,
} from "@/lib/piSignIn";

describe("buildPiAuthorizeUrl", () => {
  it("builds the implicit-flow authorize URL with the default username scope", () => {
    const url = new URL(buildPiAuthorizeUrl({
      clientId: "client-123",
      redirectUri: "https://proptriz.com/signin/pi-callback",
      state: "abc",
    }));
    expect(url.origin + url.pathname).toBe("https://accounts.pinet.com/oauth/authorize");
    expect(url.searchParams.get("response_type")).toBe("token");
    expect(url.searchParams.get("client_id")).toBe("client-123");
    expect(url.searchParams.get("redirect_uri")).toBe("https://proptriz.com/signin/pi-callback");
    expect(url.searchParams.get("scope")).toBe("username");
    expect(url.searchParams.get("state")).toBe("abc");
  });

  it("joins several scopes with spaces", () => {
    const url = new URL(buildPiAuthorizeUrl({
      clientId: "c", redirectUri: "https://x.test/cb", state: "s", scopes: ["username", "wallet_address"],
    }));
    expect(url.searchParams.get("scope")).toBe("username wallet_address");
  });
});

describe("piRedirectUri", () => {
  it("appends the callback path without a double slash", () => {
    expect(piRedirectUri("https://proptriz.com")).toBe("https://proptriz.com/signin/pi-callback");
    expect(piRedirectUri("https://proptriz.com/")).toBe("https://proptriz.com/signin/pi-callback");
  });
});

describe("parsePiCallback", () => {
  it("reads a successful fragment", () => {
    expect(parsePiCallback("#access_token=tok&token_type=Bearer&expires_in=3600&state=s1"))
      .toEqual({ kind: "token", accessToken: "tok", state: "s1" });
  });

  it("reads an error fragment", () => {
    expect(parsePiCallback("#error=access_denied&state=s1")).toEqual({ kind: "error", error: "access_denied", state: "s1" });
  });

  it("prefers the error when both are present", () => {
    expect(parsePiCallback("#error=server_error&access_token=tok&state=s").kind).toBe("error");
  });

  it("rejects an empty or unrelated fragment", () => {
    expect(parsePiCallback("")).toEqual({ kind: "invalid" });
    expect(parsePiCallback("#foo=bar")).toEqual({ kind: "invalid" });
  });
});

describe("state", () => {
  it("makes a hex state of two characters per byte, with an optional prefix", () => {
    const bytes = new Uint8Array([0, 15, 255, 16]);
    expect(makeState(bytes)).toBe("000fff10");
    expect(makeState(bytes, APP_STATE_PREFIX)).toBe("app.000fff10");
  });

  it("matches only a saved, identical state", () => {
    expect(stateMatches("abc", "abc")).toBe(true);
    expect(stateMatches("abc", "abd")).toBe(false);
    expect(stateMatches(null, "")).toBe(false);
    expect(stateMatches("", "")).toBe(false);
    expect(stateMatches(undefined, "abc")).toBe(false);
  });

  it("tells app-started sign-ins apart", () => {
    expect(isAppState("app.123")).toBe(true);
    expect(isAppState("123")).toBe(false);
  });

  it("hands the fragment to the app's URL scheme", () => {
    expect(appHandoffUrl("#access_token=t&state=app.1")).toBe("com.proptriz.app://signin/pi-callback#access_token=t&state=app.1");
  });
});

describe("classifyPiError", () => {
  it("maps Pi's documented errors", () => {
    expect(classifyPiError("access_denied")).toBe("cancelled");
    expect(classifyPiError("cancelled")).toBe("cancelled");
    expect(classifyPiError("expired")).toBe("expired");
    expect(classifyPiError("server_error")).toBe("failed");
    expect(classifyPiError("something_new")).toBe("failed");
  });
});

describe("safeReturnPath", () => {
  it("keeps same-site paths", () => {
    expect(safeReturnPath("/property/add?x=1")).toBe("/property/add?x=1");
  });

  it("sends anything else home", () => {
    for (const bad of [null, undefined, "", "https://evil.test", "//evil.test", "/\\evil.test", "javascript:alert(1)", "/signin/pi-callback"]) {
      expect(safeReturnPath(bad)).toBe("/");
    }
  });
});

describe("isPiBrowserUserAgent", () => {
  it("detects Pi Browser", () => {
    expect(isPiBrowserUserAgent("Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 PiBrowser/2.9.1")).toBe(true);
    expect(isPiBrowserUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36")).toBe(false);
    expect(isPiBrowserUserAgent(undefined)).toBe(false);
  });
});

describe("client ID", () => {
  const original = process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID;
  afterEach(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID;
    else process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID = original;
  });

  it("is configured only when the env var has a value", () => {
    delete process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID;
    expect(isPiSignInConfigured()).toBe(false);
    process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID = "   ";
    expect(isPiSignInConfigured()).toBe(false);
    process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID = " id-1 ";
    expect(isPiSignInConfigured()).toBe(true);
    expect(piSignInClientId()).toBe("id-1");
  });
});
