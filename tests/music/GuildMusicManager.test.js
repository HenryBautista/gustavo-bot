const mockPlayer = {
  on: jest.fn(),
  play: jest.fn(),
  stop: jest.fn(),
  pause: jest.fn(),
  unpause: jest.fn(),
  state: { status: 'idle' },
};

const mockConnection = {
  on: jest.fn(),
  subscribe: jest.fn(),
  destroy: jest.fn(),
  state: { status: 'ready' },
};

jest.mock('@discordjs/voice', () => ({
  createAudioPlayer: jest.fn(() => mockPlayer),
  createAudioResource: jest.fn(),
  AudioPlayerStatus: { Idle: 'idle' },
  VoiceConnectionStatus: { Ready: 'ready', Destroyed: 'destroyed', Disconnected: 'disconnected' },
  entersState: jest.fn().mockResolvedValue(undefined),
  joinVoiceChannel: jest.fn(() => mockConnection),
}));

const mockYtdlpProc = { kill: jest.fn(), on: jest.fn(), off: jest.fn() };
// yt-dlp's stdout is a real Readable, and _buildResource now waits for it to yield
// audio before playing, so the stub has to emit some bytes.
jest.mock('../../src/music/sources/ytdlp', () => ({
  stream: jest.fn(() => {
    const { Readable } = require('stream');
    return { stream: Readable.from([Buffer.from('fake audio')]), process: mockYtdlpProc };
  }),
}));

const { createAudioResource } = require('@discordjs/voice');
const { stream: ytdlpStream } = require('../../src/music/sources/ytdlp');
const { getManager } = require('../../src/music/GuildMusicManager');

const mockVoiceChannel = {
  id: 'vc-1',
  name: 'General',
  members: { filter: jest.fn(() => ({ size: 1 })) },
  guild: { id: 'guild-1', voiceAdapterCreator: jest.fn() },
};

function track(overrides = {}) {
  return { title: 'Test Song', url: 'https://youtube.com/watch?v=test', source: 'youtube', duration: 180, thumbnail: null, quality: null, ...overrides };
}

let guildId = 0;
function freshManager() {
  const manager = getManager(`test-guild-${++guildId}`);
  // Prevent actual playback; we test queue state only
  jest.spyOn(manager, '_playNext').mockImplementation(() => {});
  return manager;
}

afterEach(() => {
  jest.clearAllMocks();
  mockPlayer.state.status = 'idle';
});

describe('GuildMusicManager.add', () => {
  test('pushes one track to the queue', async () => {
    const manager = freshManager();
    await manager.add(track(), mockVoiceChannel);
    expect(manager.queue).toHaveLength(1);
  });

  test('returns true when queue was empty (started fresh)', async () => {
    const manager = freshManager();
    const result = await manager.add(track(), mockVoiceChannel);
    expect(result).toBe(true);
  });

  test('returns false when a track is already playing', async () => {
    const manager = freshManager();
    manager.currentTrack = track({ title: 'Now Playing' });
    const result = await manager.add(track(), mockVoiceChannel);
    expect(result).toBe(false);
  });

  test('stores textChannel reference when provided', async () => {
    const manager = freshManager();
    const fakeChannel = { send: jest.fn() };
    await manager.add(track(), mockVoiceChannel, fakeChannel);
    expect(manager.textChannel).toBe(fakeChannel);
  });
});

describe('GuildMusicManager.addMany', () => {
  test('pushes all tracks to the queue', async () => {
    const manager = freshManager();
    const tracks = [track({ title: 'A' }), track({ title: 'B' }), track({ title: 'C' })];
    await manager.addMany(tracks, mockVoiceChannel);
    expect(manager.queue).toHaveLength(3);
  });

  test('returns true when queue was empty', async () => {
    const manager = freshManager();
    const result = await manager.addMany([track()], mockVoiceChannel);
    expect(result).toBe(true);
  });

  test('returns false when a track is already playing', async () => {
    const manager = freshManager();
    manager.currentTrack = track();
    const result = await manager.addMany([track()], mockVoiceChannel);
    expect(result).toBe(false);
  });

  test('preserves queue order', async () => {
    const manager = freshManager();
    const tracks = [track({ title: 'First' }), track({ title: 'Second' }), track({ title: 'Third' })];
    await manager.addMany(tracks, mockVoiceChannel);
    expect(manager.queue[0].title).toBe('First');
    expect(manager.queue[1].title).toBe('Second');
    expect(manager.queue[2].title).toBe('Third');
  });
});

describe('GuildMusicManager.stop', () => {
  test('clears queue and currentTrack', () => {
    const manager = freshManager();
    manager.queue = [track(), track()];
    manager.currentTrack = track();
    manager.connection = { destroy: jest.fn(), state: { status: 'ready' } };
    manager.stop();
    expect(manager.queue).toHaveLength(0);
    expect(manager.currentTrack).toBeNull();
  });

  test('destroys voice connection', () => {
    const manager = freshManager();
    const fakeConn = { destroy: jest.fn() };
    manager.connection = fakeConn;
    manager.stop();
    expect(fakeConn.destroy).toHaveBeenCalled();
  });
});

describe('GuildMusicManager.skip', () => {
  test('calls player.stop()', () => {
    const manager = freshManager();
    manager.skip();
    expect(manager.player.stop).toHaveBeenCalled();
  });
});

describe('GuildMusicManager.pause and resume', () => {
  test('pause() calls player.pause()', () => {
    const manager = freshManager();
    manager.pause();
    expect(manager.player.pause).toHaveBeenCalled();
  });

  test('resume() calls player.unpause()', () => {
    const manager = freshManager();
    manager.resume();
    expect(manager.player.unpause).toHaveBeenCalled();
  });
});

describe('GuildMusicManager.clearQueue', () => {
  test('vacía la cola y devuelve el número de tracks eliminados', () => {
    const manager = freshManager();
    manager.queue = [track({ title: 'A' }), track({ title: 'B' }), track({ title: 'C' })];
    const count = manager.clearQueue();
    expect(manager.queue).toHaveLength(0);
    expect(count).toBe(3);
  });

  test('no afecta currentTrack', () => {
    const manager = freshManager();
    const playing = track({ title: 'Now Playing' });
    manager.currentTrack = playing;
    manager.queue = [track(), track()];
    manager.clearQueue();
    expect(manager.currentTrack).toBe(playing);
  });

  test('devuelve 0 cuando la cola ya está vacía', () => {
    const manager = freshManager();
    const count = manager.clearQueue();
    expect(count).toBe(0);
    expect(manager.queue).toHaveLength(0);
  });
});

describe('GuildMusicManager guild isolation', () => {
  test('different guild IDs get independent queues', async () => {
    const m1 = freshManager();
    const m2 = freshManager();
    await m1.add(track({ title: 'Guild 1 Song' }), mockVoiceChannel);
    expect(m1.queue).toHaveLength(1);
    expect(m2.queue).toHaveLength(0);
  });
});

describe('GuildMusicManager — yt-dlp process cleanup', () => {
  test('stop() calls kill on the current yt-dlp process when one exists', () => {
    const manager = freshManager();
    const fakeProc = { kill: jest.fn() };
    manager._currentYtdlpProc = fakeProc;
    manager.connection = { destroy: jest.fn() };
    manager.stop();
    expect(fakeProc.kill).toHaveBeenCalledWith('SIGKILL');
  });

  test('stop() is safe when no yt-dlp process is running', () => {
    const manager = freshManager();
    manager.connection = { destroy: jest.fn() };
    expect(() => manager.stop()).not.toThrow();
  });

  test('_currentYtdlpProc is null after stop()', () => {
    const manager = freshManager();
    manager._currentYtdlpProc = { kill: jest.fn() };
    manager.connection = { destroy: jest.fn() };
    manager.stop();
    expect(manager._currentYtdlpProc).toBeNull();
  });

  test('_buildResource kills previous yt-dlp process before starting a new one', async () => {
    const manager = freshManager();
    const oldProc = { kill: jest.fn() };
    manager._currentYtdlpProc = oldProc;
    await manager._buildResource(track());
    expect(oldProc.kill).toHaveBeenCalledWith('SIGKILL');
  });

  test('_buildResource devuelve un recurso cuando yt-dlp envía audio', async () => {
    const manager = freshManager();
    createAudioResource.mockReturnValue({ fake: 'resource' });
    const resource = await manager._buildResource(track());
    expect(resource).toEqual({ fake: 'resource' });
  });

  test('_buildResource devuelve null cuando yt-dlp cierra el stream sin audio', async () => {
    const manager = freshManager();
    const { Readable } = require('stream');
    ytdlpStream.mockReturnValueOnce({ stream: Readable.from([]), process: mockYtdlpProc });
    const resource = await manager._buildResource(track());
    expect(resource).toBeNull();
    expect(createAudioResource).not.toHaveBeenCalled();
  });
});

describe('GuildMusicManager — anuncio de canción', () => {
  function setup() {
    const manager = freshManager();
    const sent = [];
    manager.textChannel = {
      send: jest.fn(async (payload) => {
        const msg = { payload, delete: jest.fn().mockResolvedValue(undefined) };
        sent.push(msg);
        return msg;
      }),
    };
    jest.spyOn(manager, '_buildResource').mockResolvedValue({ fake: 'resource' });
    const play = async (t) => {
      manager.currentTrack = t;
      await manager._buildAndPlay(t);
      await manager._nowPlayingTask;
    };
    return { manager, sent, play };
  }
  const text = (msg) => msg.payload.embeds[0].data.description;

  test('anuncia cada canción y borra el anuncio anterior', async () => {
    const { manager, sent, play } = setup();
    manager.queue = [track()];
    await play(track({ title: 'Uno', duration: 1024 }));
    expect(text(sent[0])).toContain('Uno');
    expect(text(sent[0])).toContain('17:04');
    expect(text(sent[0])).toContain('1 en cola');
    expect(sent[0].delete).not.toHaveBeenCalled();

    await play(track({ title: 'Dos' }));
    expect(text(sent[1])).toContain('Dos');
    expect(sent[0].delete).toHaveBeenCalledTimes(1);
    expect(sent[1].delete).not.toHaveBeenCalled();
  });

  test('stop() borra el último anuncio', async () => {
    const { manager, sent, play } = setup();
    await play(track());
    manager.stop();
    await manager._nowPlayingTask;
    expect(sent[0].delete).toHaveBeenCalledTimes(1);
  });

  test('borra el último anuncio cuando se acaba la cola', async () => {
    const { manager, sent, play } = setup();
    await play(track());
    manager._playNext.mockRestore();
    manager.currentTrack = null;
    manager._playNext();
    await manager._nowPlayingTask;
    expect(sent[0].delete).toHaveBeenCalledTimes(1);
  });

  test('no reproduce ni anuncia si se hizo stop mientras cargaba', async () => {
    const { manager, sent } = setup();
    const t = track();
    manager.currentTrack = t;
    const pending = manager._buildAndPlay(t);
    manager.stop();
    await pending;
    await manager._nowPlayingTask;
    expect(manager.player.play).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });

  test('un fallo al enviar no afecta la reproducción ni los anuncios siguientes', async () => {
    const { manager, sent, play } = setup();
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    manager.textChannel.send.mockRejectedValueOnce(new Error('Missing Permissions'));
    await play(track());
    expect(manager.player.play).toHaveBeenCalledTimes(1);
    await play(track({ title: 'Siguiente' }));
    expect(sent).toHaveLength(1);
  });
});
