'use client';

// Pi Sign-in redirect page: https://<site>/signin/pi-callback#access_token=...
//
// Pi only redirects to https pages on our verified domain, so the Android/iOS
// app's Pi Sign-in lands here in the system browser. A `state` starting with
// "app." means the app started it: hand the whole fragment to the app through
// its URL scheme (see src/lib/nativeAuth.ts). The token stays in the fragment,
// which is never sent to any server.
//
// Register this exact URL (without a trailing slash) as a Redirect URI in the
// Pi Developer Portal, under Pi Sign-in.

import { useEffect, useState } from 'react';
import { APP_STATE_PREFIX, APP_URL_SCHEME } from '@/lib/nativeAuth';

export default function PiSignInCallbackPage() {
  const [appUrl, setAppUrl] = useState<string | null>(null);
  const [notFromApp, setNotFromApp] = useState(false);

  useEffect(() => {
    const fragment = window.location.hash.slice(1);
    const state = new URLSearchParams(fragment).get('state') ?? '';
    if (!state.startsWith(APP_STATE_PREFIX)) {
      setNotFromApp(true);
      return;
    }
    const url = `${APP_URL_SCHEME}://signin/pi-callback#${fragment}`;
    setAppUrl(url);
    // Clear the token from this page's address and history, then hand off.
    window.history.replaceState(null, '', window.location.pathname);
    window.location.href = url;
  }, []);

  return (
    <main className="w-full min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      {notFromApp ? (
        <>
          <p className="text-sm text-gray-600">This sign-in link is for the Proptriz app.</p>
          <a href="/" className="text-[#1e5f74] font-semibold underline">Go to Proptriz</a>
        </>
      ) : (
        <>
          <p className="text-sm text-gray-600">Returning you to the Proptriz app…</p>
          {appUrl && (
            <a
              href={appUrl}
              className="px-5 py-3 rounded-xl text-white font-bold"
              style={{ background: 'linear-gradient(135deg,#143d4d,#1e5f74)' }}
            >
              Open the Proptriz app
            </a>
          )}
        </>
      )}
    </main>
  );
}
