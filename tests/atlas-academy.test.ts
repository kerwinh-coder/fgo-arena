import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAtlasServants, normalizeAtlasServant } from '../src/data/atlasAcademy';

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

  it('requests the selected region and all seven basic classes', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([
      { id: 2, name: 'Archer Example', className: 'Archer' },
      { id: 1, name: 'Saber Example', className: 'Saber' },
    ]), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchAtlasServants('JP');
    const requestedUrl = new URL(fetchMock.mock.calls[0][0] as string);
    expect(requestedUrl.pathname).toBe('/basic/JP/svt/search');
    expect(requestedUrl.searchParams.getAll('className')).toHaveLength(7);
    expect(requestedUrl.searchParams.get('lang')).toBe('en');
    expect(result.map((servant) => servant.name)).toEqual(['Archer Example', 'Saber Example']);
  });

  it('surfaces HTTP errors rather than silently returning an empty roster', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unavailable', { status: 503 })));
    await expect(fetchAtlasServants('NA')).rejects.toThrow('HTTP 503');
  });
});
