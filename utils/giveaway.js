const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    MessageFlags,
    TextDisplayBuilder
} = require("discord.js");
const db = require("../database");
const { hasPremium } = require("./entitlements");

const GIVEAWAY_COLOR = 0x2B2D31;
const V2 = MessageFlags.IsComponentsV2;
const SUPPORT_INVITE = "rgvaneUnDe";
const finalizingGiveaways = new Set();
let supportGuildIdPromise;

function textDisplay(content) {
    return new TextDisplayBuilder().setContent(content);
}

function button(customId, label, style, disabled = false) {
    return new ButtonBuilder()
        .setCustomId(customId)
        .setLabel(label)
        .setStyle(style)
        .setDisabled(disabled);
}

function uniqueEntrantIds(giveaway) {
    return [...new Set((Array.isArray(giveaway?.entries) ? giveaway.entries : [])
        .map((id) => String(id))
        .filter(Boolean))];
}

function giveawayText(giveaway) {
    const winnerCount = Number(giveaway.winnerCount) || 1;
    const winnerLabel = `${winnerCount} winner${winnerCount === 1 ? "" : "s"}`;
    const entered = uniqueEntrantIds(giveaway).length;
    let timing;

    if (giveaway.cancelled) {
        timing = "cancelled";
    } else if (giveaway.ended) {
        const endedAt = Math.floor((giveaway.endedAt || giveaway.endTime || Date.now()) / 1000);
        timing = `ended <t:${endedAt}:R> · <t:${endedAt}:f>`;
    } else if (giveaway.paused) {
        timing = "paused";
    } else {
        const end = Math.floor(giveaway.endTime / 1000);
        timing = `ends <t:${end}:R> · <t:${end}:f>`;
    }

    const bonusLine = giveaway.cancelled || giveaway.ended
        ? ""
        : `\n-# bonus entries: +1 with Fare Premium · +1 for being in [support server](https://discord.gg/${SUPPORT_INVITE})`;

    return [
        "-# ⋆ giveaway",
        `## ${giveaway.prize || "Giveaway"}`,
        timing,
        `**${winnerLabel}** · **${entered}** entered · hosted by <@${giveaway.hostId}>${bonusLine}`
    ].join("\n");
}

function publicGiveawayPayload(giveaway) {
    const locked = Boolean(giveaway.ended || giveaway.cancelled);
    const row = new ActionRowBuilder().addComponents(
        button("giveaway_enter", "Enter", ButtonStyle.Primary, locked || giveaway.paused),
        button("giveaway_entrants", `Entrants (${uniqueEntrantIds(giveaway).length})`, ButtonStyle.Secondary, false),
        button("giveaway_manage", "Manage", ButtonStyle.Secondary, locked)
    );
    const container = new ContainerBuilder()
        .setAccentColor(GIVEAWAY_COLOR)
        .addTextDisplayComponents(textDisplay(giveawayText(giveaway)))
        .addActionRowComponents(row);

    return {
        content: null,
        embeds: [],
        components: [container],
        flags: V2,
        allowedMentions: { parse: [] }
    };
}

function privatePayload(content, rows = []) {
    const container = new ContainerBuilder()
        .setAccentColor(GIVEAWAY_COLOR)
        .addTextDisplayComponents(textDisplay(content));
    if (rows.length) container.addActionRowComponents(...rows);

    return {
        components: [container],
        flags: V2 | MessageFlags.Ephemeral,
        allowedMentions: { parse: [] }
    };
}

function entrantsPayload(giveaway) {
    const ids = uniqueEntrantIds(giveaway);
    const body = ids.length
        ? ids.slice(0, 90).map((id) => `<@${id}>`).join("\n") + (ids.length > 90 ? `\n…and ${ids.length - 90} more` : "")
        : "nobody has entered yet";
    return privatePayload(`-# ⋆ entrants\n## ${giveaway.prize || "Giveaway"}\n${body}`);
}

function managePayload(giveaway, messageId) {
    const isLocked = Boolean(giveaway.ended || giveaway.cancelled);
    const timing = giveaway.paused
        ? "paused"
        : `ends <t:${Math.floor(giveaway.endTime / 1000)}:R>`;
    const content = `## ${giveaway.prize || "Giveaway"}\n${timing} · ${uniqueEntrantIds(giveaway).length} entered`;
    const rows = isLocked ? [] : [new ActionRowBuilder().addComponents(
        button(`giveaway_manage_end:${messageId}`, "End now", ButtonStyle.Primary),
        button(`giveaway_manage_pause:${messageId}`, giveaway.paused ? "Resume" : "Pause", ButtonStyle.Secondary),
        button(`giveaway_manage_cancel:${messageId}`, "Cancel", ButtonStyle.Secondary)
    )];
    return privatePayload(content, rows);
}

async function getSupportGuildId(client) {
    if (!supportGuildIdPromise) {
        supportGuildIdPromise = client.fetchInvite(SUPPORT_INVITE)
            .then((invite) => invite.guild?.id || invite.guildId || null)
            .catch((error) => {
                console.warn("GIVEAWAY SUPPORT INVITE LOOKUP ERROR:", error?.message || String(error));
                return null;
            });
    }
    return supportGuildIdPromise;
}

async function getEntryBonuses(client, userId) {
    let premium = false;
    let support = false;
    try {
        premium = await hasPremium(userId);
    } catch (error) {
        console.warn("GIVEAWAY PREMIUM LOOKUP ERROR:", error?.message || String(error));
    }

    try {
        const guildId = await getSupportGuildId(client);
        const guild = guildId ? client.guilds.cache.get(guildId) : null;
        if (guild) {
            support = Boolean(await guild.members.fetch(userId).catch(() => null));
        }
    } catch (error) {
        console.warn("GIVEAWAY SUPPORT MEMBERSHIP LOOKUP ERROR:", error?.message || String(error));
    }

    return { premium, support };
}

function drawGiveawayWinners(giveaway, entrantIds, requestedCount = giveaway.winnerCount) {
    const records = [...new Set((entrantIds || []).map(String).filter(Boolean))].map((id) => {
        const bonuses = giveaway.entryBonuses?.[id] || {};
        return {
            id,
            tickets: 1 + (bonuses.premium ? 1 : 0) + (bonuses.support ? 1 : 0)
        };
    });
    const winners = [];
    const count = Math.min(Math.max(0, Number(requestedCount) || 0), records.length);

    while (winners.length < count && records.length) {
        const totalTickets = records.reduce((sum, record) => sum + record.tickets, 0);
        let draw = Math.random() * totalTickets;
        const index = records.findIndex((record) => {
            draw -= record.tickets;
            return draw < 0;
        });
        const [winner] = records.splice(index < 0 ? records.length - 1 : index, 1);
        winners.push(winner.id);
    }

    return winners;
}

async function getGiveawayEntrantIds(client, giveaway, message = null) {
    const stored = uniqueEntrantIds(giveaway);
    if (stored.length || Array.isArray(giveaway.entries)) return stored;

    let giveawayMessage = message;
    if (!giveawayMessage) {
        const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
        giveawayMessage = channel
            ? await channel.messages.fetch(giveaway.messageId).catch(() => null)
            : null;
    }
    if (!giveawayMessage) return [];

    const reaction = giveawayMessage.reactions.cache.find((item) => item.emoji.id === "1535203898485112862");
    const users = reaction ? await reaction.users.fetch().catch(() => new Map()) : new Map();
    return [...users.values()].filter((user) => !user.bot).map((user) => user.id);
}

async function fetchGiveawayMessage(client, giveaway) {
    const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
    const message = channel
        ? await channel.messages.fetch(giveaway.messageId).catch(() => null)
        : null;
    return { channel, message };
}

async function finishGiveaway(client, giveaway, { cancelled = false, message = null } = {}) {
    const messageId = String(giveaway?.messageId || "");
    const key = `giveaway_${messageId}`;
    if (!messageId || finalizingGiveaways.has(messageId)) return { ok: false, reason: "busy" };

    finalizingGiveaways.add(messageId);
    try {
        const current = await db.get(key);
        if (!current || current.ended || current.cancelled) return { ok: false, reason: "inactive" };

        const { channel, message: fetchedMessage } = await fetchGiveawayMessage(client, current);
        const giveawayMessage = message || fetchedMessage;
        const entrants = await getGiveawayEntrantIds(client, current, giveawayMessage);
        current.entries = entrants;
        current.entryBonuses = current.entryBonuses || {};
        current.ended = true;
        current.cancelled = Boolean(cancelled);
        current.paused = false;
        current.endedAt = Date.now();
        delete current.remainingMs;

        if (!cancelled) current.winners = drawGiveawayWinners(current, entrants);
        else current.winners = [];

        await db.set(key, current);
        if (giveawayMessage) {
            await giveawayMessage.edit(publicGiveawayPayload(current)).catch((error) => {
                console.warn("GIVEAWAY END MESSAGE UPDATE ERROR:", error?.message || String(error));
            });
        }

        if (channel) {
            if (cancelled) {
                await channel.send({
                    content: `The giveaway for **${current.prize}** was cancelled.`,
                    allowedMentions: { parse: [] }
                }).catch((error) => console.warn("GIVEAWAY CANCEL NOTICE ERROR:", error?.message || String(error)));
            } else if (!current.winners.length) {
                await channel.send({
                    content: `The giveaway for **${current.prize}** ended with no valid entries.`,
                    allowedMentions: { parse: [] }
                }).catch((error) => console.warn("GIVEAWAY END NOTICE ERROR:", error?.message || String(error)));
            } else {
                await channel.send({
                    content: `Congratulations ${current.winners.map((id) => `<@${id}>`).join(", ")}! You won **${current.prize}**. Hosted by <@${current.hostId}>.`,
                    allowedMentions: { users: current.winners, parse: [] }
                }).catch((error) => console.warn("GIVEAWAY WINNER NOTICE ERROR:", error?.message || String(error)));
            }
        }

        return { ok: true, cancelled, winners: current.winners, giveaway: current };
    } finally {
        finalizingGiveaways.delete(messageId);
    }
}

async function updateGiveawayMessage(client, giveaway) {
    const { message } = await fetchGiveawayMessage(client, giveaway);
    if (!message) return false;
    await message.edit(publicGiveawayPayload(giveaway));
    return true;
}

module.exports = {
    GIVEAWAY_COLOR,
    publicGiveawayPayload,
    privatePayload,
    entrantsPayload,
    managePayload,
    uniqueEntrantIds,
    getEntryBonuses,
    drawGiveawayWinners,
    getGiveawayEntrantIds,
    finishGiveaway,
    updateGiveawayMessage
};
