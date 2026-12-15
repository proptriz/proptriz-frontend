// Push notifications in the Android and iPhone apps, through Firebase Cloud Messaging.
//
// The website uses web push (a service worker), which an app WebView can't run.
// In the app, @capacitor/push-notifications gets an FCM token for the device and
// the server sends to it like any other token. The server adds an Android
// and an Apple notification block to every message, so the phone shows it while the
// app is closed. On iOS, AppDelegate.swift swaps Apple's token for Firebase's.
//
// Needs the app's config file from the backend's Firebase project (google-services.json
// or GoogleService-Info.plist); CI writes it and sets NEXT_PUBLIC_NATIVE_PUSH=1. Without
// it, push stays off rather than crashing the app.

import { PushNotifications } from '@capacitor/push-notifications';
import { isNativeApp, nativePlatform } from '@/lib/platform';
import { notificationsApi } from '@/services/notificationApi';
import logger from '../../logger.config.mjs';

/** Must match ANDROID_CHANNEL_ID in the backend's pushNotification.service.ts. */
export const ANDROID_CHANNEL_ID = 'proptriz_alerts';

const REGISTER_TIMEOUT_MS = 20_000;

export type NativePushPermission = 'granted' | 'denied' | 'default';

/** True in an app build that was given its Firebase config. */
export const isNativePushAvailable = (): boolean =>
  isNativeApp() && process.env.NEXT_PUBLIC_NATIVE_PUSH === '1';

export async function nativePushPermission(): Promise<NativePushPermission> {
  const { receive } = await PushNotifications.checkPermissions();
  if (receive === 'granted') return 'granted';
  if (receive === 'denied') return 'denied';
  return 'default';
}

let channelReady: Promise<void> | null = null;
function ensureChannel(): Promise<void> {
  if (nativePlatform() !== 'android') return Promise.resolve(); // channels are Android only
  channelReady ??= PushNotifications.createChannel({
    id: ANDROID_CHANNEL_ID,
    name: 'Alerts',
    description: 'New listings, enquiries and other Proptriz alerts',
    importance: 4, // high: sound and a heads-up banner
    visibility: 1, // public
  }).catch((err) => {
    channelReady = null;
    logger.warn('[Push] Could not create the alerts channel:', err);
  });
  return channelReady;
}

/** Resolves with this device's FCM token once register() reports it. */
function nextToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    const handles: Array<Promise<{ remove: () => Promise<void> }>> = [];
    const done = () => handles.forEach((h) => void h.then((x) => x.remove()));
    const timer = setTimeout(() => { done(); reject(new Error('Timed out waiting for the push token')); }, REGISTER_TIMEOUT_MS);
    handles.push(PushNotifications.addListener('registration', (t) => { clearTimeout(timer); done(); resolve(t.value); }));
    handles.push(PushNotifications.addListener('registrationError', (e) => { clearTimeout(timer); done(); reject(new Error(e.error)); }));
  });
}

export type NativePushResult =
  | { token: string }
  | { token: null; reason: 'blocked' | 'dismissed' | 'failed' };

/**
 * Registers this device for push and tells the server. With `silent` it never
 * asks for permission (used on app start to refresh the token).
 */
export async function registerNativePush(language?: string, silent = false): Promise<NativePushResult> {
  try {
    let perm = await nativePushPermission();
    if (perm === 'denied') return { token: null, reason: 'blocked' };
    if (perm !== 'granted') {
      if (silent) return { token: null, reason: 'dismissed' };
      const { receive } = await PushNotifications.requestPermissions();
      perm = receive === 'granted' ? 'granted' : receive === 'denied' ? 'denied' : 'default';
      if (perm === 'denied') return { token: null, reason: 'blocked' };
      if (perm !== 'granted') return { token: null, reason: 'dismissed' };
    }

    await ensureChannel();
    const token = nextToken();
    await PushNotifications.register();
    const value = await token;

    await notificationsApi.saveTokenToServer(value, language, nativePlatform());
    logger.info('[Push] Native registration ✓');
    return { token: value };
  } catch (err) {
    logger.error('[Push] Native registration failed:', err);
    return { token: null, reason: 'failed' };
  }
}

/**
 * Fires for a push that arrives while the app is open, so the caller can refresh
 * the unread count. The plugin shows it (presentationOptions in capacitor.config.ts).
 */
export function listenForNativePush(onReceive: () => void): () => void {
  const handle = PushNotifications.addListener('pushNotificationReceived', () => onReceive());
  return () => void handle.then((h) => h.remove());
}

/**
 * Gives the alert's link when a notification is tapped. The plugin keeps a tap
 * that launched the app until a listener is added, so cold starts work too.
 */
export function listenForNativePushTaps(onTap: (link: string | undefined) => void): () => void {
  const handle = PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const data = (action.notification?.data ?? {}) as Record<string, string | undefined>;
    onTap(data.url);
  });
  return () => void handle.then((h) => h.remove());
}
