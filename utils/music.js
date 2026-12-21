function extractTracks(result) {
    if (Array.isArray(result)) return result;

    const data = result?.data;

    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.tracks)) return data.tracks;
    if (data?.track) return [data.track];
    if (data?.encoded) return [data];

    return [];
}

function formatDuration(milliseconds) {
    const value = Number(milliseconds);

    if (!Number.isFinite(value) || value <= 0) return "Live";

    const totalSeconds = Math.floor(value / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
    }

    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function clearStaleQueue(client, guildId, queue) {
    if (queue?.nowPlayingTimer) {
        clearInterval(queue.nowPlayingTimer);
        queue.nowPlayingTimer = null;
    }
    if (queue?.nowPlayingMessage) {
        void queue.nowPlayingMessage.delete().catch(() => undefined);
        queue.nowPlayingMessage = null;
    }
    if (queue?._state) {
        queue._state.native = null;
        queue._state.voiceChannelId = null;
    }
    if (!queue?.twentyFourSeven && client.queues?.get(guildId) === queue) {
        client.queues.delete(guildId);
    }
}

const { attachNativeQueue } = require('../music-engine/queue');

function getQueueForMessage(message, client) {
    if (!message.guild) {
        return { error: "Music commands can only be used in a server." };
    }

    const guildId = message.guild.id;
    const queue = client.queues?.get(guildId);
    if (!queue) return { error: "Nothing is playing in this server." };

    // DisTube is the source of truth. The compatibility queue in client.queues
    // can outlive a voice disconnect or a failed track transition.
    const distube = client.musicEngine?.distube;
    const native = distube?.getQueue?.(guildId) || null;
    const activeVoice = distube?.voices?.get?.(guildId) || null;
    const botVoiceChannelId = activeVoice?.channelId || null;
    const nativeVoiceChannelId = native?.voiceChannel?.id || null;

    if (!native || !activeVoice || !botVoiceChannelId || !nativeVoiceChannelId ||
        nativeVoiceChannelId !== botVoiceChannelId) {
        clearStaleQueue(client, guildId, queue);
        return { error: "Fare isn't connected to an active music session. Start playback again." };
    }

    // Refresh the wrapper in case DisTube replaced its native queue object.
    if (queue.native !== native) attachNativeQueue(queue, native);

    const userVoiceChannelId = message.member?.voice?.channelId || null;
    if (!userVoiceChannelId) {
        return { error: "Join Fare's voice channel to control playback." };
    }
    if (userVoiceChannelId !== botVoiceChannelId) {
        return { error: "Join the same voice channel as Fare to control playback." };
    }

    queue.voiceChannelId = botVoiceChannelId;
    return { queue };
}

function shuffleTracks(tracks) {
    for (let index = tracks.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [tracks[index], tracks[randomIndex]] = [tracks[randomIndex], tracks[index]];
    }

    return tracks;
}

function parseTimeToMilliseconds(input) {
    const value = String(input ?? "").trim();
    if (!value) return null;

    if (/^\d+(?::\d{1,2}){1,2}$/.test(value)) {
        const parts = value.split(":").map(Number);
        if (parts.slice(1).some((part) => part > 59)) return null;

        const seconds = parts.reduce((total, part) => total * 60 + part, 0);
        return seconds * 1000;
    }

    if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
    return Math.floor(Number(value) * 1000);
}

module.exports = {
    extractTracks,
    formatDuration,
    getQueueForMessage,
    shuffleTracks,
    parseTimeToMilliseconds
};
