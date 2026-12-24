const youtubeResolver = require('./YoutubePlaylistResolver');
const navidromeResolver = require('./NavidromePlaylistResolver');
const navidromeAlbumResolver = require('./NavidromeAlbumResolver');

// Add new resolvers here (e.g. SpotifyPlaylistResolver) without touching play.js
const resolvers = [youtubeResolver, navidromeResolver, navidromeAlbumResolver];

function getResolver(input) {
  return resolvers.find((r) => r.canResolve(input)) ?? null;
}

module.exports = { getResolver };
