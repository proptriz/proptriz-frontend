'use client';

// Pi Sign-in redirect page: https://<site>/signin/pi-callback#access_token=...&state=...
//
// Register this exact URL (no trailing slash) as a Redirect URI in the Pi 
// Developer Portal, under Pi Sign-in. See src/lib/piSignIn.ts for the flow.
//
//  - state starting with "app.": the Android/iOS app started it; hand the whole
//    fragment to the app through its URL scheme.
//  - otherwise: a web sign-in. Check the state saved before leaving, send the
//    token to POST /users/authenticate/pi, then go back to the page the person
//    started from. The token only lives in the fragment, which is cleared from
//    the address bar and history right away.

import { useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import axiosClient, { setAuthToken, isAccountSuspendedError } from '@/config/client';
import { AppContext } from '@/context/AppContextProvider';
import { useLanguage } from '@/i18n/LanguageContext';
import logger from '../../../../logger.config.mjs';
import {
  appHandoffUrl,
  classifyPiError,
  isAppState,
  parsePiCallback,
  PI_RETURN_STORAGE_KEY,
  PI_STATE_STORAGE_KEY,
  safeReturnPath,
  stateMatches,
  type PiSignInFailure,
} from '@/lib/piSignIn';

type Status =
  | { kind: 'working' }
  | { kind: 'app'; url: string }
  | { kind: 'failed'; reason: PiSignInFailure | 'suspended' };

function takeSaved(key: string): string | null {
  try {
    const value = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
}

export default function PiSignInCallbackPage() {
  const { setAuthUser, setRequiresOnboarding } = useContext(AppContext);
  const { t } = useLanguage();
  const router = useRouter();
  const [status, setStatus] = useState<Status>({ kind: 'working' });
  const [returnTo, setReturnTo] = useState('/');
  const started = useRef(false); // React runs effects twice in dev; the token must be used once

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const hash = window.location.hash;
    const result = parsePiCallback(hash);
    // Clear the token from the address bar and history before anything else.
    window.history.replaceState(null, '', window.location.pathname);

    if (result.kind !== 'invalid' && isAppState(result.state)) {
      const url = appHandoffUrl(hash);
      setStatus({ kind: 'app', url });
      window.location.href = url;
      return;
    }

    const expectedState = takeSaved(PI_STATE_STORAGE_KEY);
    const back = safeReturnPath(takeSaved(PI_RETURN_STORAGE_KEY));
    setReturnTo(back);

    if (result.kind === 'invalid') {
      setStatus({ kind: 'failed', reason: 'failed' });
      return;
    }
    if (!stateMatches(expectedState, result.state)) {
      logger.warn('Pi Sign-in callback state did not match.');
      setStatus({ kind: 'failed', reason: 'state' });
      return;
    }
    if (result.kind === 'error') {
      logger.warn(`Pi Sign-in returned an error: ${result.error}`);
      setStatus({ kind: 'failed', reason: classifyPiError(result.error) });
      return;
    }

    (async () => {
      try {
        const res = await axiosClient.post('/users/authenticate/pi', {}, {
          headers: { Authorization: `Bearer ${result.accessToken}` },
        });
        setAuthToken(res.data?.token);
        setAuthUser(res.data.user);
        if (res.data.requiresOnboarding) {
          setRequiresOnboarding(true);
          router.replace('/profile/edit');
        } else {
          router.replace(back);
        }
      } catch (error) {
        // Suspended: the axios interceptor has already signed out and shown the notice.
        if (isAccountSuspendedError(error)) {
          setStatus({ kind: 'failed', reason: 'suspended' });
          return;
        }
        logger.error('Pi Sign-in: backend sign-in failed.', error);
        setStatus({ kind: 'failed', reason: 'failed' });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const failureText: Record<PiSignInFailure | 'suspended', string> = {
    cancelled: t('pi_cb_cancelled'),
    expired: t('pi_cb_expired'),
    state: t('pi_cb_state'),
    failed: t('pi_cb_failed'),
    suspended: t('splash_suspended'),
  };

  const buttonClass = 'px-5 py-3 rounded-xl text-white font-bold';
  const buttonStyle = { background: 'linear-gradient(135deg,#143d4d,#1e5f74)' };

  return (
    <main className="w-full min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      {status.kind === 'working' && (
        <>
          <div
            style={{
              width: 28, height: 28, borderRadius: '50%',
              border: '3px solid #e0f0f5', borderTopColor: '#1e5f74',
              animation: 'piCbSpin 0.85s linear infinite',
            }}
          />
          <p className="text-sm text-gray-600">{t('pi_cb_signing_in')}</p>
          <style>{'@keyframes piCbSpin { to { transform: rotate(360deg); } }'}</style>
        </>
      )}

      {status.kind === 'app' && (
        <>
          <p className="text-sm text-gray-600">{t('pi_cb_returning_app')}</p>
          <a href={status.url} className={buttonClass} style={buttonStyle}>
            {t('pi_cb_open_app')}
          </a>
        </>
      )}

      {status.kind === 'failed' && (
        <>
          <p className="text-sm text-gray-600 max-w-sm">{failureText[status.reason]}</p>
          <button type="button" onClick={() => router.replace(returnTo)} className={buttonClass} style={buttonStyle}>
            {t('pi_cb_back')}
          </button>
        </>
      )}
    </main>
  );
}
