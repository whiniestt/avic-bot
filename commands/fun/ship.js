'use strict';

const { randomInt } = require('node:crypto');
const { EmbedBuilder } = require('discord.js');

function randomMember(members) {
    return members[randomInt(members.length)];
}

function getRequestedIds(message, args) {
    const ids = [];
    for (const user of message.mentions.users.values()) ids.push(user.id);

    for (const arg of args) {
        const match = String(arg).match(/^<@!?([0-9]{15,22})>$|^([0-9]{15,22})$/);
        const id = match?.[1] || match?.[2];
        if (!id) return null;
        ids.push(id);
    }

    return [...new Set(ids)];
}

module.exports = {
    name: 'ship',
    aliases: ['shipping'],
    async execute(message, args) {
        if (!message.guild) {
            return message.reply('Use `ship` in a server so Fare can pick from its members.');
        }

        const requestedIds = getRequestedIds(message, args);
        if (!requestedIds || requestedIds.length > 2 || args.length > 2) {
            return message.reply({
                content: 'Usage: `,ship` for a random pair, `,ship @member` to pair them randomly, or `,ship @member1 @member2` to choose both. Discord IDs work too.',
                allowedMentions: { parse: [] }
            });
        }

        let pair;
        try {
            if (requestedIds.length === 2) {
                if (requestedIds[0] === requestedIds[1]) {
                    return message.reply({
                        content: 'Pick two different members for a ship.',
                        allowedMentions: { parse: [] }
                    });
                }

                pair = await Promise.all(requestedIds.map(id => message.guild.members.fetch(id)));
                if (pair.some(member => member.user.bot)) {
                    return message.reply({
                        content: 'Ship real server members only — bots aren’t eligible.',
                        allowedMentions: { parse: [] }
                    });
                }
            } else {
                // Prefer the full server roster, but do not fail if Discord rejects that fetch.
                // The cache still lets the command work with members Fare already knows about.
                let roster;
                try {
                    roster = await message.guild.members.fetch();
                } catch (error) {
                    console.warn('SHIP COMMAND USING CACHED MEMBERS:', error?.message || String(error));
                    roster = message.guild.members.cache;
                }
                const eligible = [...roster.values()].filter(member => !member.user.bot);

                if (requestedIds.length === 1) {
                    const selected = roster.get(requestedIds[0]) || await message.guild.members.fetch(requestedIds[0]);
                    if (selected.user.bot) {
                        return message.reply({
                            content: 'Ship real server members only — bots aren’t eligible.',
                            allowedMentions: { parse: [] }
                        });
                    }
                    const otherMembers = eligible.filter(member => member.id !== selected.id);
                    if (!otherMembers.length) {
                        return message.reply('There aren’t enough human members in this server for a ship yet.');
                    }
                    pair = [selected, randomMember(otherMembers)];
                } else {
                    if (eligible.length < 2) {
                        return message.reply('There aren’t enough human members in this server for a ship yet.');
                    }
                    const first = randomMember(eligible);
                    const remaining = eligible.filter(member => member.id !== first.id);
                    pair = [first, randomMember(remaining)];
                }
            }
        } catch (error) {
            console.error('SHIP COMMAND MEMBER LOOKUP FAILED:', error?.message || String(error));
            return message.reply({
                content: 'I couldn’t load the server members for that ship. Please try again.',
                allowedMentions: { parse: [] }
            });
        }

        const [first, second] = pair;
        const score = randomInt(0, 101);
        const filled = Math.round(score / 10);
        const bar = `${'█'.repeat(filled)}${'░'.repeat(10 - filled)}`;
        const reactions = score >= 80 ? '💕' : score >= 50 ? '💞' : score >= 25 ? '💔' : '🫣';
        const firstName = first.displayName || first.user.globalName || first.user.username;
        const secondName = second.displayName || second.user.globalName || second.user.username;
        const title = `${firstName} × ${secondName}`.slice(0, 256);

        const embed = new EmbedBuilder()
            .setColor(0x3D4752)
            .setTitle(`💘 ${title}`)
            .setDescription(`${first} + ${second}\n\n${reactions} **${score}% compatibility**\n${bar}\n\nAlso: <@${message.author.id}> + <@1564965573367046194> — 💘 **97%**`)
            .setFooter({ text: 'Fare • Ship' })
            .setTimestamp();

        return message.reply({
            embeds: [embed],
            allowedMentions: { parse: [] }
        });
    }
};
