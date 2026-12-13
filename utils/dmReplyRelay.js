'use strict';

const db = require('../database');

const REPLY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

async function forwardDmReply(client, message) {
    if (message.guild || message.author?.bot) return false;

    const key = `fare_dm_reply_${message.author.id}`;
    let route;
    try {
        route = await db.get(key);
    } catch (error) {
        console.warn('DM REPLY ROUTE LOOKUP FAILED:', error?.message || String(error));
        return false;
    }

    if (!route || typeof route !== 'object' || !route.ownerId) return false;
    if (!Number.isFinite(Number(route.expiresAt)) || Number(route.expiresAt) <= Date.now()) {
        await db.delete(key).catch(() => undefined);
        return false;
    }

    const parts = [];
    const content = String(message.content || '').trim();
    if (content) parts.push(content);
    for (const attachment of message.attachments?.values?.() || []) {
        if (attachment.url) parts.push(attachment.url);
    }
    for (const sticker of message.stickers?.values?.() || []) {
        parts.push(`[sticker: ${sticker.name || 'unknown'}]`);
    }
    if (!parts.length) parts.push('[non-text DM]');

    const prefix = `${message.author.username} >> `;
    let forwarded = `${prefix}${parts.join('\n')}`;
    if (forwarded.length > 2000) forwarded = `${forwarded.slice(0, 1997)}…`;

    try {
        const owner = await client.users.fetch(String(route.ownerId));
        await owner.send({
            content: forwarded,
            allowedMentions: { parse: [] }
        });
        await db.set(key, {
            ownerId: String(route.ownerId),
            expiresAt: Date.now() + REPLY_WINDOW_MS
        });
    } catch (error) {
        console.warn('DM REPLY FORWARD FAILED:', error?.message || String(error));
    }

    // A routed reply should not be handled as a regular prefix/no-prefix command.
    return true;
}

module.exports = { forwardDmReply, REPLY_WINDOW_MS };
