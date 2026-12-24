const SOURCE_LABELS = {
  youtube: '🎬 YouTube',
  'spotify→youtube': '🟢 Spotify → YouTube',
  navidrome: '🎵 Navidrome',
};

function sourceLabel(source) {
  return SOURCE_LABELS[source] ?? source;
}

// 1024 → "17:04", 3725 → "1:02:05". Returns null when the duration is unknown.
function formatDuration(seconds) {
  const total = Math.floor(Number(seconds));
  if (!Number.isFinite(total) || total <= 0) return null;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

module.exports = { sourceLabel, formatDuration };
