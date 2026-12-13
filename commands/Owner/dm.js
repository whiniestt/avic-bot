'use strict';

const { PermissionFlagsBits } = require('discord.js');
const { isBotOwner } = require('../../utils/entitlements');

function reply(message, content) {
    return message.channel.send({
        content,
        allowedMentions: { parse: [] }
    });
}

module.exports = {
    name: 'dm',
    async execute(message, args, client) {
        if (!isBotOwner(message.author.id)) {
            return message.reply({
                content: 'Only a Fare bot owner can use this command.',
                allowedMentions: { parse: [] }
            });
        }

        const targetToken = args[0] || '';
        const match = targetToken.match(/^<@!?(\d+)>$|^(\d{15,22})$/);
        const targetId = match?.[1] || match?.[2];
        const text = args.slice(1).join(' ').trim();

        if (!targetId || !text) {
            return message.reply({
                content: 'Usage: `,dm @member <message>`',
                allowedMentions: { parse: [] }
            });
        }
        if (text.length > 2000) {
            return message.reply({
                content: 'The DM must be 2,000 characters or fewer.',
                allowedMentions: { parse: [] }
            });
        }

        let recipient;
        try {
            recipient = message.mentions.users.get(targetId) || await client.users.fetch(targetId);
        } catch {
            return message.reply({
                content: 'I couldn’t find that Discord user.',
                allowedMentions: { parse: [] }
            });
        }

        if (message.guild) {
            const botMember = message.guild.members.me;
            const canDeleteCommand = botMember?.permissionsIn(message.channel)
                .has(PermissionFlagsBits.ManageMessages);
            if (!canDeleteCommand) {
                return message.reply({
                    content: 'For privacy, give Fare Manage Messages in this channel or run this command in Fare’s DMs.',
                    allowedMentions: { parse: [] }
                });
            }

            try {
                await message.delete();
            } catch {
                return reply(message, 'I couldn’t remove the command message, so I did not send the DM. Try in Fare’s DMs.');
            }
        }

        try {
            await recipient.send({
                content: text,
                allowedMentions: { parse: [] }
            });
        } catch (error) {
            const cannotDM = error?.code === 50007;
            const response = cannotDM
                ? 'I couldn’t DM that user. They may have DMs from server members disabled or may have blocked Fare.'
                : 'I couldn’t deliver that DM. Please try again later.';
            return reply(message, response);
        }

        return reply(message, `DM sent to ${recipient.tag || recipient.username}.`);
    }
};
