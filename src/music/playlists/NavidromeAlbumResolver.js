const { searchAlbums, getAlbum } = require('../sources/navidrome');
const BasePlaylistResolver = require('./BasePlaylistResolver');

class NavidromeAlbumResolver extends BasePlaylistResolver {
  canResolve(input) {
    return input.toLowerCase().startsWith('nav:al:');
  }

  // No numeric-ID shortcut (unlike nav:pl:): albums such as "1989" or "21" would be
  // mistaken for IDs.
  async resolve(input, _options = {}) {
    const query = input.slice('nav:al:'.length).trim();
    if (!query) throw new Error('Escribe un nombre de álbum. Ej: `g!play nav:al:Animals`');

    const albums = await searchAlbums(query);
    if (!albums.length) throw new Error(`No encontré ningún álbum en Navidrome con "${query}".`);

    const q = query.toLowerCase();
    const best = albums.find((al) => al.name.toLowerCase() === q) ?? albums[0];
    // Libraries often hold the same album twice (e.g. a stray single-track copy with
    // different tags), so take the most complete one.
    const match = albums
      .filter((al) => al.name === best.name && al.artist === best.artist)
      .reduce((a, b) => (b.songCount > a.songCount ? b : a));
    console.log(`[NavAlbum] Match: "${match.name}" — ${match.artist} (id=${match.id})`);

    const { name, artist, tracks } = await getAlbum(match.id);
    if (!tracks.length) throw new Error(`El álbum "${name}" no tiene canciones.`);

    // Albums are queued whole: play.js skips PLAYLIST_LIMIT when `unlimited` is set.
    return { name: artist ? `${name} — ${artist}` : name, tracks, kind: 'album', unlimited: true };
  }
}

module.exports = new NavidromeAlbumResolver();
