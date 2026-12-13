'use strict';

const { PermissionFlagsBits } = require('discord.js');
const { isBotOwner } = require('../../utils/entitlements');
const db = require('../../database');
const { REPLY_WINDOW_MS } = require('../../utils/dmReplyRelay');

const REPLY_NOTICE = '\n\n(Your replies to Fare will be forwarded to Fare’s owner.)';

function reply(message, content) {
    return message.channel.send({
        content,
        allowedMentions: { parse: [] }
    });
}

function findCachedUser(client, username) {
    const wanted = String(username || '').replace(/^@/, '').toLowerCase();
    if (!wanted) return { user: null, ambiguous: false };

    const matches = new Map();
    const addIfMatching = (user, displayName = '') => {
        if (!user) return;
        const names = [user.username, user.globalName, user.tag, displayName]
            .filter(Boolean)
            .map((name) => String(name).toLowerCase());
        if (names.includes(wanted)) matches.set(user.id, user);
    };

    for (const user of client.users.cache.values()) addIfMatching(user);
    for (const guild of client.guilds.cache.values()) {
        for (const member of guild.members.cache.values()) {
            addIfMatching(member.user, member.displayName);
        }
    }

    if (matches.size === 1) return { user: matches.values().next().value, ambiguous: false };
    return { user: null, ambiguous: matches.size > 1 };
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
        const mentionOrId = targetToken.match(/^<@!?(\d+)>$|^(\d{15,22})$/);
        const targetId = mentionOrId?.[1] || mentionOrId?.[2];
        const text = args.slice(1).join(' ').trim();

        if (!targetToken || !text) {
            return message.reply({
                content: 'Usage: `dm username hi` (or `dm @member hi`).',
                allowedMentions: { parse: [] }
            });
        }
        if (text.length + REPLY_NOTICE.length > 2000) {
            return message.reply({
                content: `The DM text must be ${2000 - REPLY_NOTICE.length} characters or fewer so Fare can include its reply-forwarding notice.`,
                allowedMentions: { parse: [] }
            });
        }

        let recipient;
        if (targetId) {
            try {
                recipient = message.mentions.users.get(targetId) || await client.users.fetch(targetId);
            } catch {
                return message.reply({
                    content: 'I couldn’t find that Discord user.',
                    allowedMentions: { parse: [] }
                });
            }
        } else {
            const result = findCachedUser(client, targetToken);
            recipient = result.user;
            if (!recipient) {
                const reason = result.ambiguous
                    ? 'That name matches more than one user.'
                    : 'I couldn’t find that username in Fare’s cached users.';
                return message.reply({
                    content: `${reason} Use their Discord mention or user ID instead.`,
                    allowedMentions: { parse: [] }
                });
            }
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

        const routeKey = `fare_dm_reply_${recipient.id}`;
        let previousRoute;
        try {
            previousRoute = await db.get(routeKey);
            await db.set(routeKey, {
                ownerId: String(message.author.id),
                expiresAt: Date.now() + REPLY_WINDOW_MS
            });
        } catch (error) {
            console.error('DM REPLY ROUTE SAVE FAILED:', error?.message || String(error));
            return reply(message, 'I couldn’t set up reply forwarding, so I did not send the DM. Please try again later.');
        }

        try {
            await recipient.send({
                content: `${text}${REPLY_NOTICE}`,
                allowedMentions: { parse: [] }
            });
        } catch (error) {
            try {
                if (previousRoute) await db.set(routeKey, previousRoute);
                else await db.delete(routeKey);
            } catch (restoreError) {
                console.error('DM REPLY ROUTE RESTORE FAILED:', restoreError?.message || String(restoreError));
            }

            const cannotDM = error?.code === 50007;
            const response = cannotDM
                ? 'I couldn’t DM that user. They may have DMs from server members disabled or may have blocked Fare.'
                : 'I couldn’t deliver that DM. Please try again later.';
            return reply(message, response);
        }

        return reply(message, `DM sent to ${recipient.tag || recipient.username}. Their replies to Fare will be forwarded to you while the conversation is active (30 days after the latest reply).`);
    }
};
