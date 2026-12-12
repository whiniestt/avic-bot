'use strict';

const path = require('node:path');

const env = (name, fallback = '') => {
    const value = process.env[name];
    return value === undefined || String(value).trim() === '' ? fallback : String(value).trim();
};
const int = (name, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) => {
    const parsed = Number.parseInt(env(name), 10);
    return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};

const root = path.resolve(__dirname, '..');
const config = {
    root,
    dataDir: path.resolve(env('MUSIC_DATA_DIR', path.join(root, 'data', 'music'))),
    binDir: path.resolve(env('MUSIC_BIN_DIR', path.join(root, 'bin'))),
    debug: /^(1|true|yes|on)$/i.test(env('MUSIC_DEBUG')),
    bot: {
        maxVolume: 100,
        defaultVolume: int('MUSIC_DEFAULT_VOLUME', 100, 1, 100),
        maxPlaylistSize: int('MUSIC_MAX_PLAYLIST_SIZE', 100, 1, 500)
    },
    ytdlp: {
        path: env('YTDLP_PATH'),
        cookiesFile: env('YOUTUBE_COOKIES_FILE', env('COOKIES_FILE')),
        cookiesFromBrowser: '',
        poToken: env('YOUTUBE_PO_TOKEN'),
        extractorArgs: env('YTDLP_EXTRACTOR_ARGS'),
        concurrency: int('YTDLP_CONCURRENCY', 4, 1, 32),
        timeoutMs: int('YTDLP_TIMEOUT_SECONDS', 35, 5, 600) * 1000
    },
    ffmpegPath: env('FFMPEG_PATH'),
    spotify: {
        clientId: env('SPOTIFY_CLIENT_ID'),
        clientSecret: env('SPOTIFY_CLIENT_SECRET')
    },
    youtubeFallback: !/^(off|false|0|no)$/i.test(env('YOUTUBE_FALLBACK', 'soundcloud')),
    proxies: env('PROXY_URL').split(',').map((item) => item.trim()).filter(Boolean)
};

module.exports = config;
