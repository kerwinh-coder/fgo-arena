import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAtlasServantDetails, fetchAtlasServants, normalizeAtlasServant } from '../src/data/atlasAcademy';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Atlas Academy Servant adapter', () => {
  it('normalizes a basic Servant record into the seven-class game taxonomy', () => {
    expect(normalizeAtlasServant({
      id: 100,
      collectionNo: 25,
      name: 'Example Hero',
      className: 'SABER',
      rarity: 5,
      type: 'normal',
    })).toEqual({
      id: 100,
      collectionNo: 25,
      name: 'Example Hero',
      className: 'Saber',
      rarity: 5,
      type: 'normal',
    });
  });

  it('ignores malformed records and unsupported class names', () => {
    expect(normalizeAtlasServant(null)).toBeNull();
    expect(normalizeAtlasServant({ id: 1, name: 'Unknown', className: 'Pretender' })).toBeNull();
    expect(normalizeAtlasServant({ id: '1', name: 'Bad', className: 'Saber' })).toBeNull();
  });

  it('requests the selected region in small batches covering all seven classes', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([
        { id: 2, name: 'Archer Example', className: 'Archer' },
        { id: 1, name: 'Saber Example', className: 'Saber' },
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockImplementation(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchAtlasServants('JP');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const urls = fetchMock.mock.calls.map((call) => new URL(call[0] as string));
    expect(urls.every((url) => url.pathname === '/basic/JP/svt/search')).toBe(true);
    expect(urls.flatMap((url) => url.searchParams.getAll('className'))).toHaveLength(7);
    expect(urls.every((url) => url.searchParams.get('lang') === 'en')).toBe(true);
    expect(urls.every((url) => url.searchParams.getAll('type').join(',') === 'normal,heroine')).toBe(true);
    expect(result.map((servant) => servant.name)).toEqual(['Archer Example', 'Saber Example']);
  });

  it('loads canonical NP and skill display metadata for a selected Servant', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      noblePhantasms: [{ name: 'Excalibur', detail: 'A holy sword releases a beam.' }],
      skills: [{ name: 'Mana Burst' }, { name: 'Charisma' }],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const details = await fetchAtlasServantDetails('JP', 100);
    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/nice/JP/servant/100');
    expect(url.searchParams.get('lang')).toBe('en');
    expect(details).toEqual({
      npName: 'Excalibur',
      npDescription: 'A holy sword releases a beam.',
      skillNames: ['Mana Burst', 'Charisma'],
    });
  });

  it('falls back cleanly when Atlas has no NP display metadata', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      noblePhantasms: [],
      skills: [],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    await expect(fetchAtlasServantDetails('NA', 101)).resolves.toEqual({
      npName: null,
      npDescription: null,
      skillNames: [],
    });
  });

  it('surfaces HTTP errors rather than silently returning an empty roster', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unavailable', { status: 503 })));
    await expect(fetchAtlasServants('NA')).rejects.toThrow('HTTP 503');
  });
});
