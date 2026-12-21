'use strict';

const { PermissionsBitField } = require('discord.js');
const { getQueueForMessage } = require('../../utils/music');
const { createQueueState } = require('../../music-engine/queue');

async function getOrCreateMusicQueue(message, client) {
    if (!message.guild) return { error: 'Music can only be used in a server.' };

    const voiceChannel = message.member?.voice?.channel;
    if (!voiceChannel) return { error: 'Join a voice channel first.' };
    if (!client.musicEngineReady || !client.musicEngine?.distube) {
        return { error: 'The music service is currently unavailable. Please contact a bot admin.' };
    }

    const botMember = message.guild.members.me;
    const permissions = botMember ? voiceChannel.permissionsFor(botMember) : null;
    if (
        !permissions?.has(PermissionsBitField.Flags.Connect) ||
        !permissions?.has(PermissionsBitField.Flags.Speak)
    ) {
        return { error: 'I need permission to connect and speak in that voice channel.' };
    }

    let queue = client.queues.get(message.guild.id);
    const connectedChannelId = botMember?.voice?.channelId || null;

    // A queue can remain cached after Discord has dropped the voice connection.
    if (queue && !connectedChannelId) {
        if (queue.nowPlayingTimer) {
            clearInterval(queue.nowPlayingTimer);
            queue.nowPlayingTimer = null;
        }
        if (queue.nowPlayingMessage) {
            await queue.nowPlayingMessage.delete().catch(() => undefined);
            queue.nowPlayingMessage = null;
        }
        if (queue._state) {
            queue._state.native = null;
            queue._state.voiceChannelId = null;
        }
        if (!queue.twentyFourSeven) {
            client.queues.delete(message.guild.id);
            queue = null;
        }
    }

    if (connectedChannelId && connectedChannelId !== voiceChannel.id) {
        return { error: 'Fare is already connected to another voice channel. Use ,leave first.' };
    }

    if (queue?.native && queue.native.voiceChannel?.id !== voiceChannel.id) {
        return { error: 'The current music session is in another voice channel. Use ,leave first.' };
    }

    try {
        if (!queue) {
            queue = createQueueState(message.guild.id, {
                textChannel: message.channel,
                voiceChannelId: voiceChannel.id
            });
            client.queues.set(message.guild.id, queue);
        }
        queue.textChannel = message.channel;
        queue.voiceChannelId = voiceChannel.id;
        await client.musicEngine.distube.voices.join(voiceChannel);
        return { queue };
    } catch (error) {
        console.error('MUSIC JOIN ERROR:', error?.message || String(error));
        if (!queue.native && !queue.twentyFourSeven) {
            if (client.queues.get(message.guild.id) === queue) client.queues.delete(message.guild.id);
            await Promise.resolve(client.musicEngine.distube.voices.leave(message.guild.id)).catch(() => undefined);
        }
        return { error: "I couldn't join the voice channel. Check my voice permissions and try again." };
    }
}

module.exports = { getQueueForMessage, getOrCreateMusicQueue };
