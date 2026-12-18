'use strict';

const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { isBotOwner } = require('../../utils/entitlements');

const COLOR = 0x3D4752;

function parseUserIds(args) {
    const ids = new Set();
    for (const arg of args) {
        const match = String(arg).match(/^<@!?(\d+)>$|^(\d{15,22})$/);
        const id = match?.[1] || match?.[2];
        if (id) ids.add(id);
    }
    return [...ids];
}

module.exports = {
    name: 'leaveguild',
    aliases: ['botleave', 'removebot'],
    async execute(message, args, client) {
        if (!isBotOwner(message.author.id)) {
            return message.reply({
                content: 'Only a Fare bot owner can use this command.',
                allowedMentions: { parse: [] }
            });
        }

        const guildId = String(args[0] || '').replace(/[^0-9]/g, '');
        if (!/^\d{15,22}$/.test(guildId)) {
            return message.reply({
                content: 'Usage: ,leaveguild <server ID> [@user ...]\nFare will notify that server’s owner and the optional users before leaving.',
                allowedMentions: { parse: [] }
            });
        }

        let guild = client.guilds.cache.get(guildId);
        if (!guild) {
            guild = await client.guilds.fetch(guildId).catch(() => null);
        }
        if (!guild) {
            return message.reply({
                content: 'Fare is not in that server, or the server could not be found.',
                allowedMentions: { parse: [] }
            });
        }

        const extraUserIds = parseUserIds(args.slice(1));
        const embed = new EmbedBuilder()
            .setColor(COLOR)
            .setTitle('Fare has left the server')
            .setDescription(
                'Fare has been removed from **' + guild.name + '** by the bot owner.\n\n' +
                'The bot will now leave this server. Thank you for having Fare.\n\n' +
                '**Need help or want to stay connected?** [Join the Fare Support Server](https://discord.gg/rgvaneUnDe)'
            )
            .setThumbnail(client.user.displayAvatarURL({ extension: 'png', size: 256 }))
            .setFooter({ text: 'Fare Development' })
            .setTimestamp();

        const payload = { embeds: [embed], allowedMentions: { parse: [] } };
        let systemNoticeSent = false;
        if (guild.systemChannel?.isTextBased()) {
            try {
                const botMember = guild.members.me;
                const permissions = botMember
                    ? guild.systemChannel.permissionsFor(botMember)
                    : null;
                if (!permissions?.has(PermissionFlagsBits.ViewChannel) ||
                    !permissions?.has(PermissionFlagsBits.SendMessages)) {
                    throw new Error('Missing permission to send in the system channel.');
                }
                await guild.systemChannel.send(payload);
                systemNoticeSent = true;
            } catch (error) {
                console.warn('LEAVE GUILD SYSTEM NOTICE FAILED (' + guild.id + '):', error?.message || error);
            }
        }

        const recipientIds = new Set([guild.ownerId, ...extraUserIds].filter(Boolean));
        let dmSent = 0;
        let dmFailed = 0;
        for (const userId of recipientIds) {
            try {
                const user = await client.users.fetch(userId);
                await user.send(payload);
                dmSent++;
            } catch (error) {
                dmFailed++;
                console.warn('LEAVE GUILD DM FAILED (' + guild.id + ', ' + userId + '):', error?.message || error);
            }
        }

        const result = [
            'Fare is leaving **' + guild.name + '** (' + guild.id + ').',
            systemNoticeSent ? 'System-channel notice sent.' : 'System-channel notice could not be sent.',
            'DMs delivered: ' + dmSent + '; failed: ' + dmFailed + '.'
        ].join('\n');

        await message.reply({ content: result, allowedMentions: { parse: [] } }).catch(() => {});

        try {
            await guild.leave();
        } catch (error) {
            console.error('LEAVE GUILD FAILED (' + guild.id + '):', error?.stack || error?.message || error);
            return message.channel.send({
                content: 'Fare could not leave **' + guild.name + '**: ' + (error?.message || 'Unknown error'),
                allowedMentions: { parse: [] }
            }).catch(() => {});
        }
    }
};
