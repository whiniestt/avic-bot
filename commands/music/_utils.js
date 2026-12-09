const { PermissionsBitField } = require("discord.js");
const { getQueueForMessage } = require("../../utils/music");
const { deleteNowPlaying, playNext } = require("../../events/musicPanel");

function initializePlayerEvents(client, guildId, queue) {
    const { player } = queue;

    player.on("end", (event) => {
        const reason = String(event?.reason || "").toLowerCase();
        if (reason === "replaced" || reason === "cleanup") return;
        void playNext(client, guildId, {
            forceAdvance: reason === "stopped" || reason === "loadfailed",
            trySoundCloudFallback: reason === "loadfailed",
            trackEncoded: event?.track?.encoded || queue.current?.encoded
        }).catch((error) => {
            console.error("MUSIC QUEUE ADVANCE ERROR:", error?.message || String(error));
        });
    });
    player.on("exception", (event) => {
        const exception = event?.exception;
        console.error("MUSIC STREAM ERROR:", JSON.stringify({
            guildId: event?.guildId || guildId,
            track: queue.current?.info?.title,
            message: exception?.message || event?.message || "Unknown track exception",
            cause: exception?.cause,
            severity: exception?.severity
        }));
        void playNext(client, guildId, {
            forceAdvance: true,
            trySoundCloudFallback: true,
            trackEncoded: queue.current?.encoded
        }).catch((advanceError) => {
            console.error("MUSIC QUEUE ADVANCE ERROR:", advanceError?.message || String(advanceError));
        });
    });
    player.on("stuck", () => {
        void playNext(client, guildId, {
            forceAdvance: true,
            trySoundCloudFallback: true,
            trackEncoded: queue.current?.encoded
        }).catch((error) => {
            console.error("MUSIC QUEUE ADVANCE ERROR:", error?.message || String(error));
        });
    });
    player.on("closed", async () => {
        if (client.queues.get(guildId) !== queue) return;

        client.queues.delete(guildId);
        await deleteNowPlaying(queue);
    });
}

async function getOrCreateMusicQueue(message, client) {
    if (!message.guild) {
        return { error: "Music can only be used in a server." };
    }

    const voiceChannel = message.member?.voice?.channel;
    if (!voiceChannel) {
        return { error: "Join a voice channel first." };
    }

    if (!client.shoukaku) {
        return { error: "The music service is not initialized. Please contact a bot admin." };
    }

    const botMember = message.guild.members.me;
    const permissions = botMember ? voiceChannel.permissionsFor(botMember) : null;

    if (
        !permissions?.has(PermissionsBitField.Flags.Connect) ||
        !permissions?.has(PermissionsBitField.Flags.Speak)
    ) {
        return { error: "I need permission to connect and speak in that voice channel." };
    }

    const existingQueue = client.queues.get(message.guild.id);
    if (existingQueue && existingQueue.voiceChannelId !== voiceChannel.id) {
        return { error: "Join the same voice channel as the bot to control playback." };
    }

    if (existingQueue) {
        existingQueue.textChannel = message.channel;
        return { queue: existingQueue };
    }

    try {
        const player = await client.shoukaku.joinVoiceChannel({
            guildId: message.guild.id,
            channelId: voiceChannel.id,
            shardId: message.guild.shardId
        });

        const queue = {
            player,
            tracks: [],
            history: [],
            textChannel: message.channel,
            voiceChannelId: voiceChannel.id,
            playing: false,
            paused: false,
            current: null,
            loop: false,
            autoplay: false,
            twentyFourSeven: false,
            volume: 100,
            filterPreset: null,
            filterEnabled: false,
            advancing: false,
            advancingFrom: null,
            advancePending: false,
            advancePendingForce: false,
            advancePendingSoundCloudFallback: false,
            nowPlayingMessage: null
        };

        client.queues.set(message.guild.id, queue);
        initializePlayerEvents(client, message.guild.id, queue);
        return { queue };
    } catch (error) {
        console.error("MUSIC JOIN ERROR:", error?.message || String(error));
        return { error: "I couldn't join the voice channel. Check the Lavalink connection and try again." };
    }
}

module.exports = {
    getQueueForMessage,
    getOrCreateMusicQueue
};
