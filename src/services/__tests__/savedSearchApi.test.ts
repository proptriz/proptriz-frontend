import { keywordsFromText, searchInputFromFilter } from '../savedSearchApi';

jest.mock('@/config/client', () => ({ __esModule: true, default: {} }));

const base = {
  place: null,
  listedFor: 'all' as const,
  propertyType: 'house',
  priceMin: 0,
  priceMax: 900_000_000_000,
  priceCeiling: 900_000_000_000,
  description: '',
};

describe('keywordsFromText', () => {
  it('splits on spaces and commas, lowercases and dedupes', () => {
    expect(keywordsFromText('Pool, pool  Gym;BQ')).toEqual(['pool', 'gym', 'bq']);
  });
  it('drops words outside 2–30 characters and caps at five', () => {
    expect(keywordsFromText('a ' + 'x'.repeat(31) + ' one two three four five six')).toEqual(['one', 'two', 'three', 'four', 'five']);
  });
});

describe('searchInputFromFilter', () => {
  it('leaves out anything left at its default', () => {
    expect(searchInputFromFilter(base)).toEqual({ category: 'house' });
  });
  it('maps listing type, price range and keywords', () => {
    expect(
      searchInputFromFilter({ ...base, listedFor: 'rent', priceMin: 500_000, priceMax: 2_000_000, priceCeiling: 1_000_000_000, description: 'pool gym' }),
    ).toEqual({ category: 'house', listed_for: 'rent', min_price: 500_000, max_price: 2_000_000, keywords: ['pool', 'gym'] });
  });
  it('maps a postcode place', () => {
    expect(
      searchInputFromFilter({ ...base, place: { kind: 'postcode', code: 'LA-11', tier: 'district', label: 'Lekki', country: 'NG' } }),
    ).toMatchObject({ postcode: 'LA-11', location_label: 'Lekki' });
  });
  it('maps a named place and skips empty levels', () => {
    const out = searchInputFromFilter({
      ...base,
      place: { kind: 'place', country: 'KE', region: 'nairobi', tier: 'region', label: 'Nairobi' },
    });
    expect(out).toMatchObject({ place_country: 'KE', place_region: 'nairobi', location_label: 'Nairobi' });
    expect(out).not.toHaveProperty('place_area');
    expect(out).not.toHaveProperty('postcode');
  });
});

describe('searchUsage', () => {
  const { searchUsage } = jest.requireActual('../savedSearchApi');
  it('is at the limit with 3 of 3, and over it with 7 of 3 (older searches are kept)', () => {
    expect(searchUsage(2, 3)).toEqual({ used: 2, limit: 3, atLimit: false, overLimit: false });
    expect(searchUsage(3, 3)).toEqual({ used: 3, limit: 3, atLimit: true, overLimit: false });
    expect(searchUsage(7, 3)).toEqual({ used: 7, limit: 3, atLimit: true, overLimit: true });
  });
});

describe('savedSearchErrorLimit', () => {
  const { savedSearchErrorLimit } = jest.requireActual('../savedSearchApi');
  it('reads the limit the server sends with a 409', () => {
    expect(savedSearchErrorLimit({ response: { status: 409, data: { limit: 3 } } })).toBe(3);
    expect(savedSearchErrorLimit({ response: { status: 409, data: {} } })).toBeUndefined();
    expect(savedSearchErrorLimit(new Error('network'))).toBeUndefined();
  });
});

describe('searchInputFromFilter with a map pin', () => {
  const pin = { lat: 6.4478, lng: 3.4723 };
  it('sends the pin with the default tier (district) when no postcode or place is chosen', () => {
    expect(searchInputFromFilter({ ...base, pin })).toEqual({
      category: 'house', pin_lat: 6.4478, pin_lng: 3.4723, pin_tier: 'district',
    });
  });
  it('uses the tier the person picked', () => {
    expect(searchInputFromFilter({ ...base, pin, pinTier: 'region' }).pin_tier).toBe('region');
  });
  it('never mixes styles: a chosen place wins over the pin', () => {
    const out = searchInputFromFilter({
      ...base, pin,
      place: { kind: 'postcode', code: 'LA-11', tier: 'subregion', label: 'Eti-Osa', country: 'NG' },
    });
    expect(out.postcode).toBe('LA-11');
    expect(out.pin_lat).toBeUndefined();
    expect(out.pin_lng).toBeUndefined();
    expect(out.pin_tier).toBeUndefined();
  });
  it('ignores a pin without real coordinates', () => {
    expect(searchInputFromFilter({ ...base, pin: { lat: NaN, lng: 3 } }).pin_lat).toBeUndefined();
  });
  it('isPinSearch tells pin bodies apart', () => {
    const { isPinSearch } = jest.requireActual('../savedSearchApi');
    expect(isPinSearch(searchInputFromFilter({ ...base, pin }))).toBe(true);
    expect(isPinSearch(searchInputFromFilter(base))).toBe(false);
  });
});
