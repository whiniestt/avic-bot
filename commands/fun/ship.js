'use strict';

const { EmbedBuilder } = require('discord.js');

const FIXED_OWNER_ID = '1306606920836055043';
const FIXED_SHIP_ID = '1564965573367046194';
const FIXED_SCORE = 97;

module.exports = {
    name: 'ship',
    aliases: ['shipping'],
    async execute(message) {
        const embed = new EmbedBuilder()
            .setColor(0x3D4752)
            .setTitle('Ship')
            .setDescription(
                `<@${FIXED_OWNER_ID}> + <@${FIXED_SHIP_ID}>\n\n` +
                `**${FIXED_SCORE}% compatibility**`
            )
            .setFooter({ text: 'Fare • Ship' })
            .setTimestamp();

        return message.reply({
            embeds: [embed],
            allowedMentions: { parse: [] }
        });
    }
};
