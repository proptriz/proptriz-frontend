import { geoFromSearch, geoParams, isGeoSet, normalizeGeo, parentFor, searchWithGeo, setGeoLevel } from '../adminGeo';

describe('admin geography filter', () => {
  const full = { country: 'NG', region: 'lagos', subregion: 'eti-osa', area: 'pc:LA-11-U34' };

  it('keeps only contiguous levels', () => {
    expect(normalizeGeo({ region: 'lagos' })).toEqual({});
    expect(normalizeGeo({ country: 'NG', subregion: 'eti-osa' })).toEqual({ country: 'NG' });
    expect(normalizeGeo({ country: ' NG ', region: '' })).toEqual({ country: 'NG' });
  });

  it('changing a level clears the levels below it', () => {
    expect(setGeoLevel(full, 'region', 'oyo')).toEqual({ country: 'NG', region: 'oyo' });
    expect(setGeoLevel(full, 'country', '')).toEqual({});
    expect(setGeoLevel({ country: 'NG', region: 'lagos' }, 'subregion', 'ikeja')).toEqual({ country: 'NG', region: 'lagos', subregion: 'ikeja' });
  });

  it('knows which parent each level needs', () => {
    expect(parentFor({}, 'country')).toEqual({});
    expect(parentFor({}, 'region')).toBeNull();
    expect(parentFor({ country: 'NG' }, 'region')).toEqual({ country: 'NG' });
    expect(parentFor(full, 'area')).toEqual({ country: 'NG', region: 'lagos', subregion: 'eti-osa' });
  });

  it('round-trips through the URL and keeps other params', () => {
    const s = searchWithGeo('?stale=true&region=old', full);
    const p = new URLSearchParams(s);
    expect(p.get('stale')).toBe('true');
    expect(geoFromSearch(p)).toEqual(full);
    expect(searchWithGeo('?country=NG&region=lagos', {})).toBe('');
  });

  it('sends only what is set', () => {
    expect(geoParams({ country: 'KE' })).toEqual({ country: 'KE' });
    expect(isGeoSet({})).toBe(false);
    expect(isGeoSet({ country: 'KE' })).toBe(true);
  });
});
