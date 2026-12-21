'use strict';

const config = require('../music-engine/config');
const log = require('../music-engine/core/logger').createLogger('music');
const { createQueueState, attachNativeQueue, normalizeSong } = require('../music-engine/queue');
const { sendNowPlaying, deleteNowPlaying } = require('./musicPanel');

function getOrCreateState(client, guildId, options = {}) {
    let queue = client.queues.get(guildId);
    if (!queue) {
        queue = createQueueState(guildId, options);
        client.queues.set(guildId, queue);
    } else {
        if (options.textChannel) queue.textChannel = options.textChannel;
        if (options.voiceChannelId) queue.voiceChannelId = options.voiceChannelId;
    }
    return queue;
}

module.exports = (client) => {
    if (client.musicEngineInitializationAttached) return;
    client.musicEngineInitializationAttached = true;

    client.once('clientReady', async () => {
        try {
            const binaries = require('../music-engine/core/binaries');
            const [ytDlpPath, ffmpegPath] = await Promise.all([
                binaries.ensureYtDlp(),
                binaries.ensureFfmpeg()
            ]);
            if (!ytDlpPath || !ffmpegPath) {
                log.error('Music engine could not start: yt-dlp and ffmpeg are required. Set YTDLP_PATH and FFMPEG_PATH or allow binary downloads.');
                client.musicEngineReady = false;
                return;
            }

            config.ytdlp.path = ytDlpPath;
            config.ffmpegPath = ffmpegPath;
            const { DisTube, Events } = require('distube');
            const { SpotifyPlugin } = require('@distube/spotify');
            const {
                YouTubePlugin,
                GenericPlugin,
                RelayedSoundCloudPlugin,
                RelayedDirectLinkPlugin
            } = require('../music-engine/music/plugins');
            const { getRelay } = require('../music-engine/music/relay');

            const relay = getRelay();
            const soundcloud = new RelayedSoundCloudPlugin({ relay });
            const youtube = new YouTubePlugin({
                relay,
                fallback: config.youtubeFallback ? soundcloud : null
            });
            const spotify = new SpotifyPlugin(config.spotify.clientId && config.spotify.clientSecret
                ? { api: { clientId: config.spotify.clientId, clientSecret: config.spotify.clientSecret } }
                : {});
            const direct = new RelayedDirectLinkPlugin({ relay });
            const generic = new GenericPlugin({ relay });

            const distube = new DisTube(client, {
                plugins: [youtube, spotify, soundcloud, direct, generic],
                savePreviousSongs: true,
                emitAddSongWhenCreatingQueue: false,
                emitAddListWhenCreatingQueue: false,
                joinNewVoiceChannel: false,
                customFilters: {
                    bassboost: 'bass=g=8:f=110:w=0.6',
                    superbass: 'bass=g=14:f=75:w=0.8',
                    nightcore: 'asetrate=48000*1.25,aresample=48000',
                    vaporwave: 'asetrate=48000*0.8,aresample=48000',
                    slowed: 'atempo=0.85',
                    lofi: 'lowpass=f=3000,highpass=f=180,acrusher=bits=12:mode=log:aa=1',
                    '8d': 'apulsator=hz=0.125',
                    lowpass: 'lowpass=f=3000',
                    treble: 'treble=g=6:f=6000:w=0.7',
                    soft: 'treble=g=-4:f=5000:w=0.7,acompressor=threshold=0.12:ratio=2:attack=20:release=250',
                    pop: 'equalizer=f=120:width_type=h:width=100:g=2,equalizer=f=3000:width_type=h:width=1800:g=3',
                    karaoke: 'stereotools=mlev=0.03',
                    tremolo: 'tremolo=f=5:d=0.7',
                    vibrato: 'vibrato=f=4:d=0.75'
                },
                ffmpeg: {
                    path: ffmpegPath,
                    args: { input: { reconnect: 0, reconnect_streamed: 0, reconnect_delay_max: null } }
                }
            });

            client.musicEngine = { distube, youtube, soundcloud, relay };
            client.musicEngineReady = true;

            distube.on(Events.INIT_QUEUE, (native) => {
                const queue = getOrCreateState(client, native.id, {
                    voiceChannelId: native.voiceChannel?.id,
                    textChannel: native.textChannel
                });
                attachNativeQueue(queue, native);
            });

            distube.on(Events.PLAY_SONG, (native, song) => {
                const queue = attachNativeQueue(getOrCreateState(client, native.id), native);
                normalizeSong(song);
                queue.textChannel = native.textChannel || queue.textChannel;
                void sendNowPlaying(client, native.id, song).catch((error) => log.warn(`Could not update Fare's player panel: ${error.message}`));
                log.info(`Playing "${song.name}" from ${song.source || 'media source'} in guild ${native.id}`);
            });

            const refreshQueueState = (native) => {
                const queue = getOrCreateState(client, native.id);
                attachNativeQueue(queue, native);
            };
            distube.on(Events.ADD_SONG, refreshQueueState);
            distube.on(Events.ADD_LIST, refreshQueueState);

            distube.on(Events.FINISH, (native) => {
                const queue = client.queues.get(native.id);
                if (!queue) return;
                void deleteNowPlaying(queue);
                if (!queue.twentyFourSeven) {
                    client.queues.delete(native.id);
                    distube.voices.leave(native.id);
                }
            });

            distube.on(Events.DELETE_QUEUE, (native) => {
                const queue = client.queues.get(native.id);
                if (!queue) return;
                queue._state.native = null;
                if (!queue.twentyFourSeven) {
                    client.queues.delete(native.id);
                    distube.voices.leave(native.id);
                }
            });

            distube.on(Events.DISCONNECT, (native) => {
                const queue = client.queues.get(native.id);
                if (!queue) return;
                void deleteNowPlaying(queue);
                // DisTube has disconnected: never leave a dead native queue marked as live.
                queue._state.native = null;
                queue._state.voiceChannelId = null;
                if (!queue.twentyFourSeven && client.queues.get(native.id) === queue) {
                    client.queues.delete(native.id);
                }
            });

            distube.on(Events.ERROR, (error, native, song) => {
                const message = error?.message || String(error);
                log.warn(`${song?.name ? `${song.name}: ` : ''}${message}`);
                const queue = native && client.queues.get(native.id);
                if (queue?.textChannel) {
                    queue.textChannel.send('I couldn’t play that track from the selected source. Try another track or source.').catch(() => undefined);
                }
            });

            log.ok('DisTube music engine is ready on Fare’s existing bot client.');
        } catch (error) {
            client.musicEngineReady = false;
            log.error('Music engine initialization failed:', error?.stack || error);
        }
    });
};
