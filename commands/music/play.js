'use strict';

const { EmbedBuilder } = require('discord.js');
const { formatDuration } = require('../../utils/music');
const { getOrCreateMusicQueue } = require('./_utils');

module.exports = {
    name: 'play',
    aliases: ['p'],

    async execute(message, args) {
        const client = message.client;
        if (!args.length) return message.reply('Give me a song name or URL.');
        if (!message.guild) return message.reply('Music can only be used in a server.');
        if (!message.member?.voice?.channel) return message.reply('Join a voice channel first.');
        if (!client.musicEngineReady || !client.musicEngine?.distube) {
            return message.reply('The music service is currently unavailable.');
        }

        const query = args.join(' ').trim();
        const queueResult = await getOrCreateMusicQueue(message, client);
        if (queueResult.error) return message.reply(queueResult.error);
        const { queue } = queueResult;
        const voiceChannel = message.member.voice.channel;
        const nativeBefore = queue.native;
        const beforeCount = nativeBefore?.songs?.length || 0;
        const isAppending = Boolean(nativeBefore?.songs?.length);
        queue.textChannel = message.channel;

        const engine = client.musicEngine;
        engine.playLocks ||= new Map();
        const previous = engine.playLocks.get(message.guild.id) || Promise.resolve();
        const run = previous.catch(() => undefined).then(() => engine.distube.play(
            voiceChannel,
            query,
            {
                member: message.member,
                textChannel: message.channel,
                metadata: { requesterId: message.author.id, guildId: message.guild.id }
            }
        ));
        engine.playLocks.set(message.guild.id, run.catch(() => undefined));

        try {
            await run;
            if (!isAppending) return;

            const native = client.musicEngine.distube.getQueue(message.guild.id);
            const added = native?.songs?.slice(beforeCount) || [];
            if (!added.length) return;
            const firstTrack = added[0];
            const title = firstTrack.playlist?.name
                ? `Added **${firstTrack.playlist.name}** (${added.length} tracks) to the queue.`
                : added.length > 1
                    ? `Added **${added.length} tracks** to the queue.`
                    : `Added **${firstTrack.name || 'Track'}** to the queue.`;
            const embed = new EmbedBuilder()
                .setColor('#FFFFFF')
                .setTitle('Added to Queue')
                .setDescription([
                    title,
                    `Duration: \`${firstTrack.isLive ? 'Live' : formatDuration((Number(firstTrack.duration) || 0) * 1000)}\``,
                    `Requested by ${message.author}`
                ].join('\n'))
                .setFooter({ text: 'Fare Music' });
            if (firstTrack.thumbnail) embed.setThumbnail(firstTrack.thumbnail);
            return message.channel.send({ embeds: [embed] });
        } catch (error) {
            console.error('MUSIC ERROR:', error?.stack || error?.message || String(error));
            if (!queue.native && !queue.twentyFourSeven) {
                client.queues.delete(message.guild.id);
                await Promise.resolve(client.musicEngine.distube.voices.leave(message.guild.id)).catch(() => undefined);
            }
            return message.reply('I couldn’t find or play that track. Try another song name or URL.');
        }
    }
};
