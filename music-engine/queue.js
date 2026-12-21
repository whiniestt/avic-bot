'use strict';

const FILTER_NAMES = {
    bassboost: 'bassboost',
    superbass: 'superbass',
    nightcore: 'nightcore',
    vaporwave: 'vaporwave',
    slowed: 'slowed',
    lofi: 'lofi',
    '8d': '8d',
    lowpass: 'lowpass',
    treble: 'treble',
    soft: 'soft',
    pop: 'pop',
    karaoke: 'karaoke',
    tremolo: 'tremolo',
    vibrato: 'vibrato'
};

function normalizeSong(song) {
    if (!song || song.__fareMusicSong) return song;
    Object.defineProperty(song, '__fareMusicSong', { value: true, configurable: true });
    Object.defineProperty(song, 'info', {
        configurable: true,
        get() {
            return {
                title: this.name || 'Unknown track',
                length: Math.max(0, Number(this.duration) || 0) * 1000,
                author: this.uploader?.name || '',
                artworkUrl: this.thumbnail || null,
                sourceName: this.source || '',
                uri: this.url || '',
                isStream: Boolean(this.isLive)
            };
        }
    });
    Object.defineProperty(song, 'requestedBy', {
        configurable: true,
        get() {
            const requester = this.member?.user || this.user || this.member;
            if (requester) return requester;
            const id = this.metadata?.requesterId;
            return id ? `<@${id}>` : 'Unknown';
        }
    });
    return song;
}

function tracksProxy(state) {
    const target = [];
    const songs = () => state.native?.songs || state.pendingSongs;
    return new Proxy(target, {
        get(_target, property) {
            const list = songs();
            if (property === 'length') return Math.max(0, list.length - (state.native ? 1 : 0));
            if (property === Symbol.iterator) {
                const view = list.slice(state.native ? 1 : 0).map(normalizeSong);
                return view[Symbol.iterator].bind(view);
            }
            if (property === 'push') return (...items) => state.native ? list.push(...items.map(normalizeSong)) - 1 : list.push(...items.map(normalizeSong));
            if (property === 'unshift') return (...items) => state.native
                ? (list.splice(1, 0, ...items.map(normalizeSong)), list.length - 1)
                : list.unshift(...items.map(normalizeSong));
            if (property === 'shift') return () => state.native ? list.splice(1, 1)[0] : list.shift();
            if (property === 'pop') return () => state.native ? (list.length > 1 ? list.pop() : undefined) : list.pop();
            if (property === 'splice') return (start, deleteCount, ...items) => {
                const offset = state.native ? 1 : 0;
                const index = Math.max(0, Number(start) < 0 ? list.length + Number(start) : Number(start)) + offset;
                const available = Math.max(0, list.length - offset);
                const count = deleteCount === undefined ? available : Math.max(0, Number(deleteCount));
                return list.splice(index, count, ...items.map(normalizeSong));
            };
            if (property === 'slice') return (start = 0, end = undefined) => list.slice(
                (state.native ? 1 : 0) + start,
                end === undefined ? undefined : (state.native ? 1 : 0) + end
            ).map(normalizeSong);
            if (property === 'map' || property === 'forEach' || property === 'filter' || property === 'find' || property === 'some' || property === 'every' || property === 'reduce' || property === 'includes' || property === 'indexOf') {
                const view = list.slice(state.native ? 1 : 0).map(normalizeSong);
                return view[property].bind(view);
            }
            if (property === 'toJSON') return () => list.slice(state.native ? 1 : 0).map(normalizeSong);
            if (typeof property === 'string' && /^\d+$/.test(property)) return normalizeSong(list[Number(property) + (state.native ? 1 : 0)]);
            return Reflect.get(target, property);
        },
        set(_target, property, value) {
            const list = songs();
            const offset = state.native ? 1 : 0;
            if (property === 'length') {
                const length = Math.max(0, Number(value) || 0);
                list.splice(offset + length);
                return true;
            }
            if (typeof property === 'string' && /^\d+$/.test(property)) {
                list[Number(property) + offset] = normalizeSong(value);
                return true;
            }
            return Reflect.set(target, property, value);
        },
    });
}

function createQueueState(guildId, { textChannel = null, voiceChannelId = null } = {}) {
    const state = {
        guildId,
        native: null,
        textChannel,
        voiceChannelId,
        pendingSongs: [],
        history: [],
        autoplayValue: false,
        pausedValue: false,
        volumeValue: 100,
        loopValue: false,
        twentyFourSeven: false,
        filterPreset: null,
        filterEnabled: false,
        nowPlayingMessage: null
    };
    const queue = {
        id: guildId,
        _state: state,
        player: {
            setPaused: async (paused) => {
                const native = state.native;
                if (!native) throw new Error('No active music queue.');
                if (paused) return native.pause();
                return native.resume();
            },
            setGlobalVolume: async (volume) => {
                const native = state.native;
                state.volumeValue = Number(volume);
                if (!native) return;
                return native.setVolume(state.volumeValue);
            },
            seekTo: async (milliseconds) => {
                const native = state.native;
                if (!native) throw new Error('No active music queue.');
                return native.seek(Math.max(0, Number(milliseconds) / 1000));
            },
            stopTrack: async () => {
                const native = state.native;
                if (!native) throw new Error('No active music queue.');
                if (native.songs.length <= 1 && !native.autoplay) return native.stop();
                return native.skip();
            },
            clearFilters: async () => {
                const native = state.native;
                if (native) return native.filters.clear();
            },
            setFilters: async () => {
                const native = state.native;
                const name = FILTER_NAMES[state.filterPreset];
                if (!native || !name) return;
                return native.filters.set([name]);
            },
            get position() {
                return (Number(state.native?.currentTime) || 0) * 1000;
            }
        }
    };
    Object.defineProperties(queue, {
        current: {
            enumerable: true,
            get: () => normalizeSong(state.native?.songs?.[0] || null)
        },
        tracks: {
            enumerable: true,
            value: tracksProxy(state)
        },
        history: {
            enumerable: true,
            get: () => (state.native?.previousSongs || state.history).map(normalizeSong)
        },
        native: {
            enumerable: false,
            get: () => state.native
        },
        textChannel: {
            enumerable: true,
            get: () => state.textChannel || state.native?.textChannel || null,
            set: (channel) => { state.textChannel = channel; if (state.native) state.native.textChannel = channel; }
        },
        voiceChannelId: {
            enumerable: true,
            get: () => state.native?.voiceChannel?.id || state.voiceChannelId,
            set: (id) => { state.voiceChannelId = id; }
        },
        paused: {
            enumerable: true,
            get: () => state.native ? Boolean(state.native.paused) : state.pausedValue,
            set: (value) => { state.pausedValue = Boolean(value); }
        },
        playing: {
            enumerable: true,
            get: () => Boolean(state.native?.playing && state.native?.songs?.length)
        },
        autoplay: {
            enumerable: true,
            get: () => state.native ? Boolean(state.native.autoplay) : state.autoplayValue,
            set: (value) => { state.autoplayValue = Boolean(value); if (state.native) state.native.autoplay = Boolean(value); }
        },
        volume: {
            enumerable: true,
            get: () => Number(state.native?.volume ?? state.volumeValue),
            set: (value) => { state.volumeValue = Number(value); if (state.native) state.native.volume = Number(value); }
        },
        loop: {
            enumerable: true,
            get: () => state.native ? state.native.repeatMode === 1 : state.loopValue,
            set: (value) => { state.loopValue = Boolean(value); if (state.native) state.native.repeatMode = value ? 1 : 0; }
        },
        twentyFourSeven: {
            enumerable: true,
            get: () => state.twentyFourSeven,
            set: (value) => { state.twentyFourSeven = Boolean(value); }
        },
        filterPreset: {
            enumerable: true,
            get: () => state.filterPreset,
            set: (value) => { state.filterPreset = value; }
        },
        filterEnabled: {
            enumerable: true,
            get: () => state.filterEnabled,
            set: (value) => { state.filterEnabled = Boolean(value); }
        },
        nowPlayingMessage: {
            enumerable: true,
            get: () => state.nowPlayingMessage,
            set: (value) => { state.nowPlayingMessage = value; }
        }
    });
    return queue;
}

function attachNativeQueue(queue, native) {
    if (!queue || !native) return queue;
    const state = queue._state;
    state.native = native;
    state.voiceChannelId = native.voiceChannel?.id || state.voiceChannelId;
    state.textChannel = native.textChannel || state.textChannel;
    native.songs?.forEach(normalizeSong);
    native.previousSongs?.forEach(normalizeSong);
    native.autoplay = state.autoplayValue || Boolean(native.autoplay);
    native.volume = Number(state.volumeValue ?? native.volume ?? 100);
    native.repeatMode = state.loopValue ? 1 : (native.repeatMode || 0);
    const filterName = FILTER_NAMES[state.filterPreset];
    if (state.filterEnabled && filterName) native.filters.set([filterName]);
    return queue;
}

module.exports = { createQueueState, attachNativeQueue, normalizeSong, FILTER_NAMES };
