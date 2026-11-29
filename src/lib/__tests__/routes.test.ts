// Record links: path form on the web, ?id= form in the app's static export.
jest.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' } }));

const load = (target?: string) => {
  const before = process.env.NEXT_PUBLIC_APP_TARGET;
  if (target) process.env.NEXT_PUBLIC_APP_TARGET = target;
  else delete process.env.NEXT_PUBLIC_APP_TARGET;
  let mod!: typeof import('../routes');
  jest.isolateModules(() => { mod = require('../routes'); });
  process.env.NEXT_PUBLIC_APP_TARGET = before;
  return mod;
};

describe('record links', () => {
  it('use path routes on the web', () => {
    const r = load();
    expect(r.propertyDetailsHref('p1')).toBe('/property/details/p1');
    expect(r.propertyDetailsHref('p1', 'flat-in-lagos')).toBe('/property/details/p1?slug=flat-in-lagos');
    expect(r.propertyEditHref('p1')).toBe('/property/edit/p1');
    expect(r.propertyReviewsHref('p1')).toBe('/property/reviews/p1');
    expect(r.propertyMapHref('p1')).toBe('/property/detail-map/p1');
  });

  it('use ?id= in the app build', () => {
    const r = load('mobile');
    expect(r.propertyDetailsHref('p1')).toBe('/property/details?id=p1');
    expect(r.propertyDetailsHref('p1', 'flat-in-lagos')).toBe('/property/details?id=p1&slug=flat-in-lagos');
    expect(r.propertyEditHref('p 1')).toBe('/property/edit?id=p+1');
    expect(r.propertyMapHref('p1')).toBe('/property/detail-map?id=p1');
  });

});
