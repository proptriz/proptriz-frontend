// Sign-in inside the Android/iOS app (Capacitor).
//
// The web sign-in methods don't work in an app WebView: Google blocks its web
// button there, and window.Pi.authenticate only works inside Pi Browser. So:
//  - Google: native Google sign-in (Credential Manager / GoogleSignIn), whose ID
//    token goes to the existing POST /users/authenticate/google.
//  - Apple (iOS only): native Sign in with Apple -> POST /users/authenticate/apple.
//  - Pi: Pi Sign-in (OAuth implicit flow at accounts.pinet.com) in the system
//    browser. Pi only redirects to https pages on our verified domain, so the
//    redirect is the web page /signin/pi-callback, which hands the token back
//    to the app through the app's URL scheme. The token then goes to the
//    existing POST /users/authenticate/pi. Shared Pi Sign-in logic (also used
//    by the web) lives in src/lib/piSignIn.ts.
//
// The backend's session cookie isn't sent cross-site from the app, so the
// session JWT is kept in Capacitor Preferences and sent as a Bearer header.

import { Preferences } from '@capacitor/preferences';
import { Browser } from '@capacitor/browser';
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { SocialLogin } from '@capgo/capacitor-social-login';
import axiosClient, { setAuthToken } from '@/config/client';
import { isNativeApp, nativePlatform } from '@/lib/platform';
import {
  APP_STATE_PREFIX,
  APP_URL_SCHEME,
  buildPiAuthorizeUrl,
  classifyPiError,
  makeState,
  parsePiCallback,
  piRedirectUri,
  piSignInClientId,
} from '@/lib/piSignIn';

const TOKEN_KEY = 'proptriz.session';
const PI_STATE_KEY = 'proptriz.pi_state';

export interface AuthResponse {
  user: any;
  token: string;
  requiresOnboarding?: boolean;
}

// ─── Session token ───────────────────────────────────────────────────────────

export async function saveNativeSession(token: string | null | undefined) {
  if (!isNativeApp()) return;
  if (token) await Preferences.set({ key: TOKEN_KEY, value: token });
  else await Preferences.remove({ key: TOKEN_KEY });
}

/** Puts the saved session token (if any) on API requests. Call before /users/me. */
export async function restoreNativeSession(): Promise<boolean> {
  if (!isNativeApp()) return false;
  const { value } = await Preferences.get({ key: TOKEN_KEY });
  if (value) setAuthToken(value);
  return Boolean(value);
}

// ─── Google / Apple ──────────────────────────────────────────────────────────

let initialized: Promise<void> | null = null;

function initSocialLogin() {
  if (!initialized) {
    const webClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    const iOSClientId = process.env.NEXT_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    initialized = SocialLogin.initialize({
      google: {
        webClientId,
        iOSClientId,
        iOSServerClientId: webClientId,
        mode: 'online',
        // The backend only needs the ID token. Without this, Android runs a second
        // "authorize" step that the stock BridgeActivity cannot route, and sign-in fails.
        skipAuthOnlyAuthorizationAfterSignIn: true,
      },
      apple: nativePlatform() === 'ios' ? {} : undefined,
    }).catch((err) => {
      initialized = null; // allow a retry
      throw err;
    });
  }
  return initialized;
}

export const isAppleSignInAvailable = () => isNativeApp() && nativePlatform() === 'ios';

export async function signInWithGoogleNative(): Promise<AuthResponse> {
  await initSocialLogin();
  const res = await SocialLogin.login({ provider: 'google', options: {} });
  const result = res.result as { responseType?: string; idToken?: string | null };
  if (result.responseType !== 'online' || !result.idToken) {
    throw new Error('Google sign-in returned no ID token');
  }
  const { data } = await axiosClient.post<AuthResponse>('/users/authenticate/google', { idToken: result.idToken });
  return data;
}

export async function signInWithAppleNative(): Promise<AuthResponse> {
  await initSocialLogin();
  const res = await SocialLogin.login({ provider: 'apple', options: { scopes: ['email', 'name'] } });
  const result = res.result as { idToken?: string | null; profile?: { givenName?: string | null; familyName?: string | null } };
  if (!result.idToken) throw new Error('Apple sign-in returned no identity token');
  const { data } = await axiosClient.post<AuthResponse>('/users/authenticate/apple', {
    identityToken: result.idToken,
    givenName: result.profile?.givenName ?? undefined,
    familyName: result.profile?.familyName ?? undefined,
  });
  return data;
}

export async function signOutNative() {
  await saveNativeSession(null);
  if (!isNativeApp()) return;
  try {
    await initSocialLogin();
    await SocialLogin.logout({ provider: 'google' });
  } catch {
    // Not signed in with Google, or the plugin isn't set up: nothing to do.
  }
}

// ─── Pi Sign-in ──────────────────────────────────────────────────────────────

// The app's pages run at https://localhost, so the redirect uses the public site.
const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL || 'https://proptriz.com';

/**
 * Opens Pi Sign-in in the system browser and resolves with the backend's
 * response once the callback comes back to the app. Rejects on error,
 * cancellation (browser closed) or after 5 minutes.
 */
export async function signInWithPiNative(): Promise<AuthResponse> {
  const clientId = piSignInClientId();
  if (!clientId) throw new Error('Pi Sign-in is not configured');

  const state = makeState(crypto.getRandomValues(new Uint8Array(16)), APP_STATE_PREFIX);
  await Preferences.set({ key: PI_STATE_KEY, value: state });

  const authorizeUrl = buildPiAuthorizeUrl({ clientId, redirectUri: piRedirectUri(siteUrl()), state });

  const hash = await new Promise<string>((resolve, reject) => {
    const cleanups: Array<() => void> = [];
    const done = (fn: () => void) => { cleanups.forEach((c) => c()); fn(); };

    const timer = setTimeout(() => done(() => reject(new Error('PI_AUTH_TIMEOUT'))), 5 * 60_000);
    cleanups.push(() => clearTimeout(timer));

    App.addListener('appUrlOpen', (event: URLOpenListenerEvent) => {
      const fragment = piCallbackFragment(event.url);
      if (fragment === null) return;
      void Browser.close().catch(() => {});
      done(() => resolve(fragment));
    }).then((h) => cleanups.push(() => void h.remove()));

    // Closing the browser before the callback means the person gave up. Wait a
    // moment, because on iOS the browser closes just before the URL arrives.
    Browser.addListener('browserFinished', () => {
      setTimeout(() => done(() => reject(new Error('PI_AUTH_CANCELLED'))), 1500);
    }).then((h) => cleanups.push(() => void h.remove()));

    Browser.open({ url: authorizeUrl, presentationStyle: 'popover' }).catch((err) => done(() => reject(err)));
  });

  const { value: expected } = await Preferences.get({ key: PI_STATE_KEY });
  await Preferences.remove({ key: PI_STATE_KEY });
  const result = parsePiCallback(hash);
  if (result.kind === 'invalid') throw new Error('Pi Sign-in returned no access token');
  if (!expected || result.state !== expected) throw new Error('Pi Sign-in state mismatch');
  if (result.kind === 'error') {
    throw new Error(classifyPiError(result.error) === 'cancelled' ? 'PI_AUTH_CANCELLED' : `Pi Sign-in failed: ${result.error}`);
  }

  const { data } = await axiosClient.post<AuthResponse>('/users/authenticate/pi', {}, {
    headers: { Authorization: `Bearer ${result.accessToken}` },
  });
  return data;
}

/** The fragment of an app URL like com.proptriz.app://signin/pi-callback#access_token=..., else null. */
export function piCallbackFragment(url: string): string | null {
  const prefix = `${APP_URL_SCHEME}://signin/pi-callback`;
  if (!url.startsWith(prefix)) return null;
  const hashAt = url.indexOf('#');
  return hashAt >= 0 ? url.slice(hashAt + 1) : '';
}
