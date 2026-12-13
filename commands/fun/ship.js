'use strict';

const { EmbedBuilder } = require('discord.js');

const FIXED_SHIP_ID = '1564965573367046194';
const FIXED_SCORE = 97;

module.exports = {
    name: 'ship',
    aliases: ['shipping'],
    async execute(message) {
        const requesterName = message.member?.displayName ||
            message.author?.globalName ||
            message.author?.username ||
            'You';
        const bar = '█████████░';

        const embed = new EmbedBuilder()
            .setColor(0x3D4752)
            .setTitle(`💘 ${requesterName} × 97%`)
            .setDescription(
                `<@${message.author.id}> + <@${FIXED_SHIP_ID}>\n\n` +
                `💕 **${FIXED_SCORE}% compatibility**\n${bar}`
            )
            .setFooter({ text: 'Fare • Ship' })
            .setTimestamp();

        return message.reply({
            embeds: [embed],
            allowedMentions: { parse: [] }
        });
    }
};
