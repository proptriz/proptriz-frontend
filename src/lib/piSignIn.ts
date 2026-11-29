// Pi Sign-in (https://developers.minepi.com/docs/use-native-features/PiSignIn).
//
// Pi Sign-in is OAuth's implicit flow at accounts.pinet.com: the browser goes to
// the authorize page, the person approves, and Pi redirects back to
// /signin/pi-callback with the access token in the URL fragment
// (#access_token=...&state=...). The fragment is never sent to a server; the
// callback page reads it and sends the token to the existing
// POST /users/authenticate/pi as a Bearer header. The backend checks it against
// Pi's GET /v2/me, the same check as for Pi.authenticate tokens.
//
// Where it is used:
//  - Web, outside Pi Browser: the "Continue with Pi" button redirects to Pi
//    Sign-in (Pi.authenticate only works inside Pi Browser).
//  - Inside Pi Browser the SDK's Pi.authenticate is still used, because it also
//    grants the "payments" scope, which Pi Sign-in doesn't offer.
//  - The Android/iOS app (ft-mobile-app) starts Pi Sign-in with a state that
//    starts with APP_STATE_PREFIX; the callback page hands those back to the app.
//
// Everything in this file is plain logic (no React, no window) so it can be tested.

export const PI_AUTHORIZE_URL = 'https://accounts.pinet.com/oauth/authorize';
/** Register `<site>/signin/pi-callback` (no trailing slash) as a Redirect URI in the Pi Developer Portal. */
export const PI_CALLBACK_PATH = '/signin/pi-callback';
/** Pi Sign-in `state` values started by the Android/iOS app begin with this. */
export const APP_STATE_PREFIX = 'app.';
/** The Android/iOS app's URL scheme (AndroidManifest.xml, ios/App/App/Info.plist). */
export const APP_URL_SCHEME = 'com.proptriz.app';

/** sessionStorage keys for a web Pi Sign-in in progress. */
export const PI_STATE_STORAGE_KEY = 'proptriz.pi_signin_state';
export const PI_RETURN_STORAGE_KEY = 'proptriz.pi_signin_return';

export type PiSignInScope = 'username' | 'wallet_address';

/** The OAuth Client ID from the Pi Developer Portal (Pi Sign-in). Public, not a secret. */
export const piSignInClientId = (): string => process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID?.trim() ?? '';

export const isPiSignInConfigured = (): boolean => piSignInClientId() !== '';

/** Pi Browser puts "PiBrowser" in its user agent. */
export const isPiBrowserUserAgent = (userAgent: string | undefined | null): boolean =>
  /PiBrowser/i.test(userAgent ?? '');

/** Hex state value from random bytes, optionally prefixed (the app uses APP_STATE_PREFIX). */
export function makeState(randomBytes: Uint8Array, prefix = ''): string {
  return prefix + Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildPiAuthorizeUrl(options: {
  clientId: string;
  redirectUri: string;
  state: string;
  scopes?: PiSignInScope[];
}): string {
  const url = new URL(PI_AUTHORIZE_URL);
  url.searchParams.set('response_type', 'token');
  url.searchParams.set('client_id', options.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('scope', (options.scopes?.length ? options.scopes : ['username']).join(' '));
  url.searchParams.set('state', options.state);
  return url.toString();
}

/** `https://site.com/` + PI_CALLBACK_PATH, from the page's origin. */
export const piRedirectUri = (origin: string): string => origin.replace(/\/+$/, '') + PI_CALLBACK_PATH;

export type PiCallbackResult =
  | { kind: 'token'; accessToken: string; state: string }
  | { kind: 'error'; error: string; state: string }
  | { kind: 'invalid' };

/** Reads the callback fragment ("#access_token=...&state=..." or "#error=...&state=..."). */
export function parsePiCallback(hash: string): PiCallbackResult {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const state = params.get('state') ?? '';
  const error = params.get('error');
  if (error) return { kind: 'error', error, state };
  const accessToken = params.get('access_token');
  if (accessToken) return { kind: 'token', accessToken, state };
  return { kind: 'invalid' };
}

export const isAppState = (state: string): boolean => state.startsWith(APP_STATE_PREFIX);

/** The app URL that hands a callback fragment back to the Android/iOS app. */
export const appHandoffUrl = (hash: string): string =>
  `${APP_URL_SCHEME}://signin/pi-callback#${hash.replace(/^#/, '')}`;

/** True only when a state was saved and the callback echoes it exactly. */
export const stateMatches = (expected: string | null | undefined, received: string): boolean =>
  Boolean(expected) && expected === received;

/** What went wrong, for the message shown on the callback page. */
export type PiSignInFailure = 'cancelled' | 'expired' | 'state' | 'failed';

/** Pi's documented errors: access_denied, cancelled, expired, server_error. */
export function classifyPiError(error: string): PiSignInFailure {
  if (error === 'access_denied' || error === 'cancelled') return 'cancelled';
  if (error === 'expired') return 'expired';
  return 'failed';
}

/** Only same-site paths ("/x", not "//host" or "https://..."); anything else goes home. */
export function safeReturnPath(path: string | null | undefined): string {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return '/';
  if (path.startsWith(PI_CALLBACK_PATH)) return '/';
  return path;
}
