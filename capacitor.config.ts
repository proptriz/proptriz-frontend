import type { CapacitorConfig } from '@capacitor/cli';

// Android/iOS app shell. `npm run build:mobile` exports the web app to out/,
// then `npx cap sync` copies it into android/ and ios/. See MOBILE.md.
const config: CapacitorConfig = {
  // Store identifier: can't change after the first store release.
  appId: 'com.proptriz.app',
  appName: 'Proptriz',
  webDir: 'out',
  android: {
    // Origin of the app's pages is https://localhost (allowed by the backend's CORS).
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 800,
      backgroundColor: '#143d4d',
      showSpinner: false,
    },
    // Show alerts in the tray while the app is open too; by default they stay silent.
    PushNotifications: {
      presentationOptions: ['banner', 'list', 'sound', 'badge'],
    },
    SocialLogin: {
      providers: {
        google: true,
        apple: true,
        facebook: false,
        twitter: false,
      },
    },
  },
};

export default config;
