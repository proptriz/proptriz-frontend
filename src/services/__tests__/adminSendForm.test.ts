import { emptyMessage, messageProblems, pathProblem, recipientsBody, SendForm, sendBody, splitPasted } from '../adminSendForm';

const form = (over: Partial<SendForm> = {}): SendForm => ({
  mode: 'people', pickedIds: [], pasted: '', segment: {}, sendClass: 'announcement', channels: [],
  message: { ...emptyMessage(), en: { title: 'Hi {name}', body: 'News' } }, path: '', ...over,
});

describe('admin send form', () => {
  it('splits pasted text into ids and names, trimming @ and duplicates', () => {
    expect(splitPasted('@tunde, chioma\n64b7f0c2a1b2c3d4e5f60718\ntunde')).toEqual({
      ids: ['64b7f0c2a1b2c3d4e5f60718'], names: ['tunde', 'chioma'],
    });
  });

  it('builds recipients from picks plus pasted names, or from a segment', () => {
    expect(recipientsBody(form({ pickedIds: ['a'.repeat(24)], pasted: 'musa' }))).toEqual({ userIds: ['a'.repeat(24)], names: ['musa'] });
    expect(recipientsBody(form({
      mode: 'segment',
      segment: { language: 'fr', country: 'NG', subregion: 'ignored without region', activeDays: '30', listingOwners: true, role: '' },
    }))).toEqual({ segment: { language: 'fr', country: 'NG', activeDays: 30, listingOwners: true } });
  });

  it('English is required; fr/sw are both-or-nothing', () => {
    expect(messageProblems(emptyMessage())).toEqual(['English title and message are required']);
    expect(messageProblems({ ...emptyMessage(), en: { title: 'a', body: 'b' }, fr: { title: 'x', body: '' } }))
      .toEqual(['FR: fill in both title and message, or leave both empty']);
    expect(messageProblems({ ...emptyMessage(), en: { title: 'a', body: 'b' } })).toEqual([]);
  });

  it('sends only filled languages, always the inbox, and the typed count when given', () => {
    const body = sendBody(form({ channels: ['push'], message: { ...emptyMessage(), en: { title: 'A', body: 'B' }, fr: { title: 'C', body: 'D' } } }), 'id-123456', 60);
    expect(body).toMatchObject({ sendId: 'id-123456', class: 'announcement', channels: ['inbox', 'push'], confirmCount: 60 });
    expect(Object.keys(body.message)).toEqual(['en', 'fr']);
  });

  it('links must stay on this site', () => {
    expect(pathProblem('')).toBeNull();
    expect(pathProblem('/explore')).toBeNull();
    expect(pathProblem('https://evil.example')).not.toBeNull();
    expect(pathProblem('//evil.example')).not.toBeNull();
  });
});
