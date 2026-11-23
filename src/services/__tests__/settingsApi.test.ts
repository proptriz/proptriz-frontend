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
