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
//    to the app through the app's URL scheme (APP_URL_SCHEME below). The token
//    then goes to the existing POST /users/authenticate/pi.
//
// The backend's session cookie isn't sent cross-site from the app, so the
// session JWT is kept in Capacitor Preferences and sent as a Bearer header.

import { Preferences } from '@capacitor/preferences';
import { Browser } from '@capacitor/browser';
import { App, type URLOpenListenerEvent } from '@capacitor/app';
import { SocialLogin } from '@capgo/capacitor-social-login';
import axiosClient, { setAuthToken } from '@/config/client';
import { isNativeApp, nativePlatform } from '@/lib/platform';

/** Must match the scheme in AndroidManifest.xml and ios/App/App/Info.plist. */
export const APP_URL_SCHEME = 'com.proptriz.app';
export const PI_CALLBACK_PATH = '/signin/pi-callback';
/** Pi Sign-in `state` values from the app start with this, so the web callback page knows to hand off. */
export const APP_STATE_PREFIX = 'app.';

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

export const isPiSignInConfigured = () => Boolean(process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID);

const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL || 'https://proptriz.com').replace(/\/$/, '');

function randomState() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return APP_STATE_PREFIX + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Opens Pi Sign-in in the system browser and resolves with the backend's
 * response once the callback comes back to the app. Rejects on error,
 * cancellation (browser closed) or after 5 minutes.
 */
export async function signInWithPiNative(): Promise<AuthResponse> {
  const clientId = process.env.NEXT_PUBLIC_PI_SIGNIN_CLIENT_ID;
  if (!clientId) throw new Error('Pi Sign-in is not configured');

  const state = randomState();
  await Preferences.set({ key: PI_STATE_KEY, value: state });

  const authorize = new URL('https://accounts.pinet.com/oauth/authorize');
  authorize.searchParams.set('response_type', 'token');
  authorize.searchParams.set('client_id', clientId);
  authorize.searchParams.set('redirect_uri', siteUrl() + PI_CALLBACK_PATH);
  authorize.searchParams.set('scope', 'username');
  authorize.searchParams.set('state', state);

  const fragment = await new Promise<URLSearchParams>((resolve, reject) => {
    const cleanups: Array<() => void> = [];
    const done = (fn: () => void) => { cleanups.forEach((c) => c()); fn(); };

    const timer = setTimeout(() => done(() => reject(new Error('PI_AUTH_TIMEOUT'))), 5 * 60_000);
    cleanups.push(() => clearTimeout(timer));

    App.addListener('appUrlOpen', (event: URLOpenListenerEvent) => {
      const params = piCallbackParams(event.url);
      if (!params) return;
      void Browser.close().catch(() => {});
      done(() => resolve(params));
    }).then((h) => cleanups.push(() => void h.remove()));

    // Closing the browser before the callback means the person gave up. Wait a
    // moment, because on iOS the browser closes just before the URL arrives.
    Browser.addListener('browserFinished', () => {
      setTimeout(() => done(() => reject(new Error('PI_AUTH_CANCELLED'))), 1500);
    }).then((h) => cleanups.push(() => void h.remove()));

    Browser.open({ url: authorize.toString(), presentationStyle: 'popover' }).catch((err) => done(() => reject(err)));
  });

  const { value: expected } = await Preferences.get({ key: PI_STATE_KEY });
  await Preferences.remove({ key: PI_STATE_KEY });
  if (!expected || fragment.get('state') !== expected) throw new Error('Pi Sign-in state mismatch');

  const error = fragment.get('error');
  if (error) throw new Error(error === 'cancelled' || error === 'access_denied' ? 'PI_AUTH_CANCELLED' : `Pi Sign-in failed: ${error}`);

  const accessToken = fragment.get('access_token');
  if (!accessToken) throw new Error('Pi Sign-in returned no access token');

  const { data } = await axiosClient.post<AuthResponse>('/users/authenticate/pi', {}, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return data;
}

/** The fragment params of an app URL like com.proptriz.app://signin/pi-callback#access_token=..., else null. */
export function piCallbackParams(url: string): URLSearchParams | null {
  const prefix = `${APP_URL_SCHEME}://signin/pi-callback`;
  if (!url.startsWith(prefix)) return null;
  const hashAt = url.indexOf('#');
  const queryAt = url.indexOf('?');
  const raw = hashAt >= 0 ? url.slice(hashAt + 1) : queryAt >= 0 ? url.slice(queryAt + 1) : '';
  return new URLSearchParams(raw);
}
