// Where this code is running.
//
// isAppBuild is fixed at build time: true for the Android/iOS bundle
// (`npm run build:mobile`, NEXT_PUBLIC_APP_TARGET=mobile), false for the web.
// isNativeApp() checks at run time that Capacitor's native bridge is present.

import { Capacitor } from '@capacitor/core';

export const isAppBuild = process.env.NEXT_PUBLIC_APP_TARGET === 'mobile';

export const isNativeApp = (): boolean => isAppBuild && Capacitor.isNativePlatform();

export const nativePlatform = (): 'ios' | 'android' | 'web' =>
  Capacitor.getPlatform() as 'ios' | 'android' | 'web';
