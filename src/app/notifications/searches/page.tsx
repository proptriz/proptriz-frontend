'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Header from '@/components/shared/Header';
import Splash from '@/components/shared/Splash';
import { useAuth } from '@/context/AppContextProvider';
import { useLanguage } from '@/i18n/LanguageContext';
import { interpolate } from '@/i18n/translations';
import { relativeTime } from '@/lib/relativeTime';
import { TRANS_CATEGORIES } from '@/types/property';
import { SavedSearch, SavedSearchFrequency, savedSearchApi, searchUsage } from '@/services/savedSearchApi';
import MoreSearchesInterest from '@/components/property/MoreSearchesInterest';

const money = (n: number) => `₦${n.toLocaleString()}`;

export default function SavedSearchesPage() {
  const { authUser } = useAuth();
  const { t } = useLanguage();

  const [items, setItems] = useState<SavedSearch[] | null>(null);
  // The person's own limit, from the server. Unknown until the list loads.
  const [limit, setLimit] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await savedSearchApi.list();
      setItems(r.items);
      setLimit(r.limit);
      setFailed(false);
    } catch {
      setFailed(true);
      setItems((cur) => cur ?? []);
    }
  }, []);

  useEffect(() => { if (authUser) void load(); }, [authUser, load]);

  const change = async (id: string, patch: { active?: boolean; frequency?: SavedSearchFrequency }) => {
    setBusyId(id);
    try {
      const updated = await savedSearchApi.update(id, patch);
      setItems((cur) => cur?.map((s) => (s.id === id ? updated : s)) ?? cur);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    setBusyId(id);
    try {
      await savedSearchApi.remove(id);
      setItems((cur) => cur?.filter((s) => s.id !== id) ?? cur);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
      setConfirmId(null);
    }
  };

  if (!authUser) return <Splash showFooter />;

  const summary = (s: SavedSearch): string => {
    const parts: string[] = [];
    parts.push(s.location?.label || t('saved_anywhere'));
    if (s.listed_for) parts.push(s.listed_for === 'rent' ? t('filter_rent') : t('filter_sale'));
    const cat = TRANS_CATEGORIES.find((c) => c.value === s.category);
    if (cat) parts.push(t(cat.labelKey));
    if (s.min_price != null && s.max_price != null) {
      parts.push(interpolate(t('saved_price_between'), { a: money(s.min_price), b: money(s.max_price) }));
    } else if (s.min_price != null) {
      parts.push(interpolate(t('saved_price_from'), { n: money(s.min_price) }));
    } else if (s.max_price != null) {
      parts.push(interpolate(t('saved_price_to'), { n: money(s.max_price) }));
    }
    if (s.keywords.length) parts.push(s.keywords.join(', '));
    return parts.join(' · ');
  };

  return (
    <main
      className="w-full min-h-full md:max-w-[650px] mx-auto pb-10"
      style={{ background: '#f5f7f9', fontFamily: "'DM Sans', sans-serif" }}
    >
      <Header />
      <div className="px-4 pt-4">
        <div className="flex items-center justify-between mb-1">
          <h1 className="text-lg font-bold text-[#111827]">{t('saved_page_title')}</h1>
          <Link href="/notifications" className="text-xs font-semibold text-[#1e5f74]">
            {t('alerts_inbox_title')}
          </Link>
        </div>
        <p className="text-xs text-[#6b7280] mb-1">{t('saved_page_intro')}</p>
        {items && items.length > 0 && limit !== null && (() => {
          const usage = searchUsage(items.length, limit);
          return (
            <div className="mb-3">
              <p className="text-[11px] text-[#9ca3af]">
                {interpolate(t(usage.overLimit ? 'saved_count_over' : 'saved_count'), { used: items.length, max: limit })}
              </p>
              {usage.atLimit && <MoreSearchesInterest className="mt-1.5" />}
            </div>
          );
        })()}

        {failed && <p className="text-sm text-red-500 mb-3" role="alert">{t('saved_err_generic')}</p>}

        {items && items.length === 0 && !failed && (
          <p className="text-sm text-[#6b7280] bg-white rounded-xl p-4">{t('saved_empty')}</p>
        )}

        <ul className="flex flex-col gap-3">
          {items?.map((s) => (
            <li
              key={s.id}
              className={`bg-white rounded-xl p-4 shadow-sm ${s.active ? '' : 'opacity-70'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-bold text-[#111827] break-words">{s.name}</p>
                {!s.active && (
                  <span className="text-[10px] font-semibold text-[#92400e] bg-[#fef3c7] rounded-full px-2 py-0.5 flex-shrink-0">
                    {t('saved_paused')}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#4b5563] mt-1 break-words">{summary(s)}</p>
              <p className="text-[11px] text-[#9ca3af] mt-1">
                {s.match_count > 0
                  ? `${interpolate(t('saved_matched'), { n: s.match_count })}${
                      s.last_matched_at ? ` · ${relativeTime(s.last_matched_at, t)}` : ''
                    }`
                  : t('saved_never_matched')}
              </p>

              <div className="flex items-center gap-2 mt-3 flex-wrap">
                {(['instant', 'daily'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    disabled={busyId === s.id}
                    aria-pressed={s.frequency === f}
                    onClick={() => s.frequency !== f && change(s.id, { frequency: f })}
                    className={`text-xs font-semibold rounded-full px-3 py-1.5 border ${
                      s.frequency === f
                        ? 'bg-[#1e5f74] text-white border-[#1e5f74]'
                        : 'bg-white text-[#4b5563] border-[#e5e7eb]'
                    }`}
                  >
                    {f === 'instant' ? t('saved_freq_instant') : t('saved_freq_daily')}
                  </button>
                ))}
                <span className="flex-1" />
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() => change(s.id, { active: !s.active })}
                  className="text-xs font-semibold text-[#1e5f74]"
                >
                  {s.active ? t('saved_pause') : t('saved_resume')}
                </button>
                {confirmId === s.id ? (
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === s.id}
                      onClick={() => remove(s.id)}
                      className="text-xs font-bold text-red-600"
                      aria-label={t('saved_delete_confirm')}
                    >
                      {t('saved_delete')}
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="text-xs text-[#6b7280]">
                      {t('saved_cancel')}
                    </button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirmId(s.id)} className="text-xs font-semibold text-red-500">
                    {t('saved_delete')}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
