import { duplicateCandidatesFromError, duplicateDraft, isListingLimitError } from '../listingChecks';

jest.mock('@/config/client', () => ({ __esModule: true, default: {} }));

describe('listing checks', () => {
  it('maps the form to the draft the server compares (coordinates are [lat, lng])', () => {
    expect(duplicateDraft({
      title: 'Flat', category: 'house', listedFor: 'rent', currency: 'NGN', renewPeriod: 'Yearly',
      price: '5000000', coordinates: [6.4478, 3.4723], postcodeInput: ' ',
    })).toEqual({ title: 'Flat', category: 'house', listed_for: 'rent', currency: 'NGN', period: 'yearly', price: '5000000', latitude: 6.4478, longitude: 3.4723 });
    expect(duplicateDraft({ title: 'Plot', category: 'land', listedFor: 'sale', currency: 'NGN', renewPeriod: 'Yearly', price: '1', coordinates: [0, 0] }))
      .not.toHaveProperty('period');
  });

  it('recognises the duplicate warning and the daily limit from create', () => {
    const cands = [{ id: 'p1' }];
    expect(duplicateCandidatesFromError({ response: { status: 409, data: { code: 'duplicate_suspected', candidates: cands } } })).toEqual(cands);
    expect(duplicateCandidatesFromError({ response: { status: 409, data: { code: 'other' } } })).toBeNull();
    expect(duplicateCandidatesFromError(new Error('x'))).toBeNull();
    expect(isListingLimitError({ response: { status: 429, data: { code: 'listing_limit' } } })).toBe(true);
    expect(isListingLimitError({ response: { status: 429, data: {} } })).toBe(false);
  });
});
