// Links to screens for one record (a property, a tracked alert link).
//
// The web has path routes such as /property/details/:id. The mobile app is a
// static export, which has no route for ids unknown at build time, so its
// links use /property/details?id=... instead. Both forms exist on the web.

import { isAppBuild } from '@/lib/platform';

const withId = (base: string, id: string, extra?: Record<string, string | undefined>) => {
  const query = new URLSearchParams();
  if (isAppBuild) query.set('id', id);
  for (const [k, v] of Object.entries(extra ?? {})) if (v) query.set(k, v);
  const qs = query.toString();
  const path = isAppBuild ? base : `${base}/${encodeURIComponent(id)}`;
  return qs ? `${path}?${qs}` : path;
};

export const propertyDetailsHref = (id: string, slug?: string) => withId('/property/details', id, { slug });
export const propertyEditHref = (id: string) => withId('/property/edit', id);
export const propertyReviewsHref = (id: string) => withId('/property/reviews', id);
export const propertyMapHref = (id: string) => withId('/property/detail-map', id);
export const trackedLinkHref = (id: string, extra?: Record<string, string | undefined>) => withId('/n', id, extra);

/**
 * The in-app route for a link carried by a push notification. Alerts link to the
 * website (for example https://proptriz.com/n/abc?c=push); the app opens the same
 * screen inside itself. Returns null for anything that isn't a path on our site.
 */
export function appRouteFromLink(link: string | undefined | null): string | null {
  if (!link) return null;
  let url: URL;
  try {
    url = new URL(link, 'https://app.invalid');
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const extra = Object.fromEntries(url.searchParams.entries());
  const tracked = url.pathname.match(/^\/n\/([^/]+)\/?$/);
  if (tracked) return trackedLinkHref(decodeURIComponent(tracked[1]), extra);
  const details = url.pathname.match(/^\/property\/details\/([^/]+)\/?$/);
  if (details) return withId('/property/details', decodeURIComponent(details[1]), extra);
  return url.pathname + url.search;
}
