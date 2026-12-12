'use strict';

const { getQueueForMessage } = require('./_utils');
const { deleteNowPlaying } = require('../../events/musicPanel');

module.exports = {
    name: 'leave',
    async execute(message, args, client) {
        const result = getQueueForMessage(message, client);
        if (result.error) return message.reply(result.error);

        const { queue } = result;
        await deleteNowPlaying(queue);
        if (queue.native) await queue.native.stop().catch(() => undefined);
        await Promise.resolve(client.musicEngine?.distube.voices.leave(message.guild.id)).catch(() => undefined);
        client.queues.delete(message.guild.id);
        return message.reply('Stopped playback and left the voice channel.');
    }
};
