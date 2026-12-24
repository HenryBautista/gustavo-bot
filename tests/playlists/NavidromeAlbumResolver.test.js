jest.mock('../../src/music/sources/navidrome', () => ({
  searchAlbums: jest.fn(),
  getAlbum: jest.fn(),
}));

const resolver = require('../../src/music/playlists/NavidromeAlbumResolver');
const { searchAlbums, getAlbum } = require('../../src/music/sources/navidrome');

const tracks = [{ title: 'Dogs — Pink Floyd', navSongId: '1', source: 'navidrome' }];

beforeEach(() => {
  jest.resetAllMocks();
  getAlbum.mockResolvedValue({ name: 'Animals', artist: 'Pink Floyd', tracks });
});

describe('NavidromeAlbumResolver.resolve', () => {
  test('throws when query is empty', async () => {
    await expect(resolver.resolve('nav:al: ')).rejects.toThrow('nombre de álbum');
  });

  test('prefers an exact title match over the first result', async () => {
    searchAlbums.mockResolvedValue([
      { id: 'a', name: 'Animals (Live)', artist: 'X' },
      { id: 'b', name: 'Animals', artist: 'Pink Floyd' },
    ]);
    const result = await resolver.resolve('nav:al:animals');
    expect(getAlbum).toHaveBeenCalledWith('b');
    expect(result).toEqual({ name: 'Animals — Pink Floyd', tracks, kind: 'album', unlimited: true });
  });

  test('picks the most complete copy of a duplicated album, same artist only', async () => {
    searchAlbums.mockResolvedValue([
      { id: 'stray', name: 'Opera', artist: 'Queen', songCount: 1 },
      { id: 'full', name: 'Opera', artist: 'Queen', songCount: 12 },
      { id: 'other', name: 'Opera', artist: 'Otro', songCount: 30 },
    ]);
    await resolver.resolve('nav:al:queen opera');
    expect(getAlbum).toHaveBeenCalledWith('full');
  });

  test('falls back to the first result', async () => {
    searchAlbums.mockResolvedValue([{ id: 'a', name: 'Animals', artist: 'Pink Floyd' }]);
    await resolver.resolve('nav:al:pink floyd animals');
    expect(getAlbum).toHaveBeenCalledWith('a');
  });

  test('treats numeric names as names, not IDs', async () => {
    searchAlbums.mockResolvedValue([{ id: 'ts', name: '1989', artist: 'Taylor Swift' }]);
    await resolver.resolve('nav:al:1989');
    expect(searchAlbums).toHaveBeenCalledWith('1989');
    expect(getAlbum).toHaveBeenCalledWith('ts');
  });

  test('throws when nothing matches or the album is empty', async () => {
    searchAlbums.mockResolvedValueOnce([]);
    await expect(resolver.resolve('nav:al:nope')).rejects.toThrow(/nope/);
    searchAlbums.mockResolvedValueOnce([{ id: 'a', name: 'Vacío', artist: null }]);
    getAlbum.mockResolvedValueOnce({ name: 'Vacío', artist: null, tracks: [] });
    await expect(resolver.resolve('nav:al:vacío')).rejects.toThrow('no tiene canciones');
  });
});
