import { settingsFormData } from '../settingsApi';

jest.mock('@/config/client', () => ({ __esModule: true, default: {} }));
jest.mock('../../../logger.config.mjs', () => ({ __esModule: true, default: { info: jest.fn(), error: jest.fn() } }));
jest.mock('react-toastify', () => ({ toast: {} }));
jest.mock('@/utils/errorHandler', () => ({ handleApiError: jest.fn() }));

const entries = (fd: FormData) => Object.fromEntries(Array.from(fd.entries()));

describe('settingsFormData', () => {
  it('sends only the editable fields, never server ones', () => {
    const fd = settingsFormData({
      _id: 'abc', user: 'u1', image: 'https://x', createdAt: 'then', brand: 'Ada Homes', phone: '', whatsapp: '+2348012345678',
    } as any);
    expect(entries(fd)).toEqual({ brand: 'Ada Homes', phone: '', whatsapp: '+2348012345678' });
  });

  it('sends social handles as JSON, not "[object Object]"', () => {
    const fd = settingsFormData({ social_handles: { instagram: '@ada' } } as any);
    expect(fd.get('social_handles')).toBe('{"instagram":"@ada"}');
  });
});

describe('listing contact helpers', () => {
  const { hasListingContact, isContactRequiredError, safeNextPath } = jest.requireActual('../settingsApi');

  it('any one of phone, WhatsApp or email is enough', () => {
    expect(hasListingContact({ phone: '', whatsapp: '', email: '' })).toBe(false);
    expect(hasListingContact(null)).toBe(false);
    expect(hasListingContact({ whatsapp: '+2348012345678' })).toBe(true);
    expect(hasListingContact({ email: 'ada@example.com', phone: ' ' })).toBe(true);
  });

  it('recognises the server refusing a listing without contact details', () => {
    expect(isContactRequiredError({ response: { status: 422, data: { code: 'contact_required' } } })).toBe(true);
    expect(isContactRequiredError({ response: { status: 422, data: { code: 'other' } } })).toBe(false);
    expect(isContactRequiredError(new Error('x'))).toBe(false);
  });

  it('only follows ?next= to paths on this site', () => {
    expect(safeNextPath('/property/add')).toBe('/property/add');
    expect(safeNextPath('//evil.example')).toBeNull();
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath('/' + String.fromCharCode(92) + 'evil.example')).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});
