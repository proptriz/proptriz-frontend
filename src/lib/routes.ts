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
