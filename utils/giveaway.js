const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    MessageFlags,
    PermissionFlagsBits,
    TextDisplayBuilder,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require("discord.js");
const { randomInt } = require("node:crypto");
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

function uniqueIds(ids) {
    return [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(Boolean))];
}

function winnerLimit(giveaway) {
    return Math.max(1, Number(giveaway?.winnerCount) || 1);
}

function formatRemaining(milliseconds) {
    const totalMinutes = Math.max(1, Math.ceil(Math.max(0, Number(milliseconds) || 0) / 60000));
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes || !parts.length) parts.push(`${minutes}m`);
    return parts.join(" ");
}

function giveawayText(giveaway) {
    const entrants = uniqueEntrantIds(giveaway);
    const winnerCount = winnerLimit(giveaway);
    const winnerLabel = `${winnerCount} winner${winnerCount === 1 ? "" : "s"}`;

    if (giveaway.cancelled) {
        return [
            "-# ⋆ giveaway · cancelled",
            `## ${giveaway.prize || "Giveaway"}`,
            "the host called this one off",
            `-# ${entrants.length} had entered · hosted by <@${giveaway.hostId}>`
        ].join("\n");
    }

    if (giveaway.ended) {
        const endedAt = Math.floor((giveaway.endedAt || giveaway.endTime || Date.now()) / 1000);
        const winners = uniqueIds(giveaway.winners);
        const resultLine = winners.length
            ? `winner${winners.length === 1 ? "" : "s"}: ${winners.map((id) => `<@${id}>`).join(", ")}`
            : "nobody entered, so there's no winner this time";
        return [
            "-# ⋆ giveaway · ended",
            `## ${giveaway.prize || "Giveaway"}`,
            resultLine,
            `-# ${entrants.length} entered · hosted by <@${giveaway.hostId}> · ended <t:${endedAt}:R>`
        ].join("\n");
    }

    const bonusLine = `-# bonus entries: +1 with Fare Premium · +1 for being in the [support server](https://discord.gg/${SUPPORT_INVITE})`;
    const winnerLine = `**${winnerLabel}** · **${entrants.length}** entered · hosted by <@${giveaway.hostId}>`;

    if (giveaway.paused) {
        const remaining = giveaway.remainingMs ?? (Number(giveaway.endTime) - Date.now());
        return [
            "-# ⋆ giveaway · paused",
            `## ${giveaway.prize || "Giveaway"}`,
            `paused by the host · ${formatRemaining(remaining)} left when it's back`,
            winnerLine,
            bonusLine
        ].join("\n");
    }

    const end = Math.floor(Number(giveaway.endTime) / 1000);
    return [
        "-# ⋆ giveaway",
        `## ${giveaway.prize || "Giveaway"}`,
        `ends <t:${end}:R> · <t:${end}:f>`,
        winnerLine,
        bonusLine
    ].join("\n");
}

function publicGiveawayPayload(giveaway) {
    const components = [];
    if (!giveaway.cancelled) {
        const row = giveaway.ended
            ? new ActionRowBuilder().addComponents(
                button("giveaway_ended", "Ended", ButtonStyle.Secondary, true),
                button("giveaway_entrants", `Entrants (${uniqueEntrantIds(giveaway).length})`, ButtonStyle.Secondary),
                button("giveaway_manage", "Manage", ButtonStyle.Secondary)
            )
            : giveaway.paused
                ? new ActionRowBuilder().addComponents(
                    button("giveaway_entrants", `Entrants (${uniqueEntrantIds(giveaway).length})`, ButtonStyle.Secondary),
                    button("giveaway_manage", "Manage", ButtonStyle.Secondary),
                    button("giveaway_paused", "Paused", ButtonStyle.Secondary, true)
                )
                : new ActionRowBuilder().addComponents(
                    button("giveaway_enter", "Enter", ButtonStyle.Primary),
                    button("giveaway_entrants", `Entrants (${uniqueEntrantIds(giveaway).length})`, ButtonStyle.Secondary),
                    button("giveaway_manage", "Manage", ButtonStyle.Secondary)
                );
        components.push(row);
    }

    const container = new ContainerBuilder()
        .setAccentColor(GIVEAWAY_COLOR)
        .addTextDisplayComponents(textDisplay(giveawayText(giveaway)));
    if (components.length) container.addActionRowComponents(...components);

    return {
        components: [container],
        flags: V2,
        allowedMentions: { parse: [] }
    };
}

function componentsV2Payload(content, { ephemeral = false, rows = [], allowedMentions = { parse: [] } } = {}) {
    const container = new ContainerBuilder()
        .setAccentColor(GIVEAWAY_COLOR)
        .addTextDisplayComponents(textDisplay(content));
    if (rows.length) container.addActionRowComponents(...rows);

    return {
        components: [container],
        flags: V2 | (ephemeral ? MessageFlags.Ephemeral : 0),
        allowedMentions
    };
}

function privatePayload(content, rows = []) {
    return componentsV2Payload(content, { ephemeral: true, rows });
}

function canManageGiveawayMessage(message, giveaway) {
    return message?.author?.id === giveaway?.hostId ||
        Boolean(message?.member?.permissions?.has(PermissionFlagsBits.ManageGuild));
}

async function entrantsPayload(client, giveaway, page = 1) {
    const ids = uniqueEntrantIds(giveaway);
    const perPage = 7;
    const totalPages = Math.max(1, Math.ceil(ids.length / perPage));
    const currentPage = Math.min(totalPages, Math.max(1, Number(page) || 1));
    const pageIds = ids.slice((currentPage - 1) * perPage, currentPage * perPage);
    const users = await Promise.all(pageIds.map(async (id) => {
        const user = client.users.cache.get(id) || await client.users.fetch(id).catch(() => null);
        return "<@" + id + "> - @" + (user?.username || "unknown-user");
    }));
    const body = users.length ? users.join("\n") : "nobody has entered yet";
    const pageEmoji = { id: "1585670276744482939", name: "arrow19" };
    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("giveaway_entrants_delete:" + giveaway.messageId).setEmoji({ id: "1533526007112400956", name: "delete" }).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("giveaway_entrants_back:" + giveaway.messageId + ":" + currentPage).setEmoji({ id: "1533532115311005817", name: "previous" }).setStyle(ButtonStyle.Secondary).setDisabled(currentPage <= 1),
        new ButtonBuilder().setCustomId("giveaway_entrants_jump:" + giveaway.messageId).setEmoji(pageEmoji).setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("giveaway_entrants_next:" + giveaway.messageId + ":" + currentPage).setEmoji({ id: "1533532139415408881", name: "next" }).setStyle(ButtonStyle.Secondary).setDisabled(currentPage >= totalPages)
    );
    return privatePayload("-# ⋆ entrants\n## " + (giveaway.prize || "Giveaway") + "\n" + body + "\n\n-# Page " + currentPage + "/" + totalPages + " · " + ids.length + " participants", [row]);
}

function entrantsPageModal(messageId, totalPages) {
    const input = new TextInputBuilder().setCustomId("page").setLabel("Page number (1-" + totalPages + ")").setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(String(totalPages).length);
    return new ModalBuilder().setCustomId("giveaway_entrants_page:" + messageId).setTitle("Go to page").addComponents(new ActionRowBuilder().addComponents(input));
}
function managementText(giveaway) {
    const entrantCount = uniqueEntrantIds(giveaway).length;
    if (giveaway.cancelled) {
        return `-# ⋆ manage\n## ${giveaway.prize || "Giveaway"}\ncancelled · ${entrantCount} had entered`;
    }
    if (giveaway.ended) {
        const endedAt = Math.floor((giveaway.endedAt || giveaway.endTime || Date.now()) / 1000);
        const claimedCount = uniqueIds(giveaway.claimedWinners).length;
        return `-# ⋆ manage\n## ${giveaway.prize || "Giveaway"}\nended <t:${endedAt}:R> · ${entrantCount} entered\n-# ${claimedCount}/${winnerLimit(giveaway)} claimed`;
    }
    if (giveaway.paused) {
        return `-# ⋆ manage\n## ${giveaway.prize || "Giveaway"}\npaused · ${entrantCount} entered`;
    }
    return `-# ⋆ manage\n## ${giveaway.prize || "Giveaway"}\nends <t:${Math.floor(giveaway.endTime / 1000)}:R> · ${entrantCount} entered`;
}

function managePayload(giveaway, messageId) {
    let row = null;
    if (giveaway.ended && !giveaway.cancelled) {
        const rerollExcluded = new Set(uniqueIds(giveaway.rerollExcluded));
        const hasRerollCandidate = uniqueEntrantIds(giveaway).some((id) =>
            !giveaway.winners?.includes(id) && !rerollExcluded.has(id)
        ) || (!uniqueIds(giveaway.winners).length && uniqueEntrantIds(giveaway).length > 0);
        row = new ActionRowBuilder().addComponents(
            button(`giveaway_manage_reroll:${messageId}`, "Reroll", ButtonStyle.Secondary, !hasRerollCandidate)
        );
    } else if (!giveaway.cancelled) {
        row = giveaway.paused
            ? new ActionRowBuilder().addComponents(
                button(`giveaway_manage_pause:${messageId}`, "Resume", ButtonStyle.Primary),
                button(`giveaway_manage_end:${messageId}`, "End now", ButtonStyle.Secondary),
                button(`giveaway_manage_cancel:${messageId}`, "Cancel", ButtonStyle.Secondary)
            )
            : new ActionRowBuilder().addComponents(
                button(`giveaway_manage_end:${messageId}`, "End now", ButtonStyle.Primary),
                button(`giveaway_manage_pause:${messageId}`, "Pause", ButtonStyle.Secondary),
                button(`giveaway_manage_cancel:${messageId}`, "Cancel", ButtonStyle.Secondary)
            );
    }
    return privatePayload(managementText(giveaway), row ? [row] : []);
}

function cancelConfirmationPayload(giveaway, messageId, {
    ephemeral = true,
    customIdPrefix = "giveaway_manage_cancel"
} = {}) {
    const cancelButtons = new ActionRowBuilder().addComponents(
        button(`${customIdPrefix}_yes:${messageId}`, "Yes, cancel it", ButtonStyle.Danger),
        button(`${customIdPrefix}_keep:${messageId}`, "Keep it running", ButtonStyle.Secondary)
    );
    const content = `${managementText(giveaway)}\ncancel it? nobody will win`;
    return ephemeral
        ? privatePayload(content, [cancelButtons])
        : componentsV2Payload(content, { rows: [cancelButtons] });
}

function winnerAnnouncementContent(giveaway) {
    const winners = uniqueIds(giveaway.winners);
    const claimed = new Set(uniqueIds(giveaway.claimedWinners));
    const claimedCount = winners.filter((id) => claimed.has(id)).length;
    const winnerMentions = winners.map((id) => `<@${id}>`).join(", ");
    const hostMention = giveaway.hostId ? `<@${giveaway.hostId}>` : "the host";

    return `> <a:giveaway:1514859685826793504> Congratulations ${winnerMentions}! You won **${giveaway.prize}** hosted by ${hostMention}.\n> Claimed: ${claimedCount}/${winnerLimit(giveaway)}.`;
}

function winnerAllowedMentions(giveaway) {
    const users = [...new Set([
        ...uniqueIds(giveaway.winners),
        String(giveaway.hostId || "")
    ].filter(Boolean))];
    return { users, parse: [] };
}

function claimNoticePayload(giveaway, { componentsV2 = false } = {}) {
    const winners = uniqueIds(giveaway.winners);
    const claimed = new Set(uniqueIds(giveaway.claimedWinners));
    const claimedCount = winners.filter((id) => claimed.has(id)).length;
    const complete = winners.length > 0 && claimedCount === winners.length;
    const row = new ActionRowBuilder().addComponents(
        button(`giveaway_claim:${giveaway.messageId}`, complete ? "All prizes claimed" : "Claim prize", ButtonStyle.Primary, complete)
    );
    const content = winnerAnnouncementContent(giveaway);
    const allowedMentions = winnerAllowedMentions(giveaway);

    return componentsV2
        ? componentsV2Payload(content, { rows: [row], allowedMentions })
        : { content, components: [row], allowedMentions };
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
        const guild = guildId
            ? client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId).catch(() => null)
            : null;
        if (guild) support = Boolean(await guild.members.fetch(userId).catch(() => null));
    } catch (error) {
        console.warn("GIVEAWAY SUPPORT MEMBERSHIP LOOKUP ERROR:", error?.message || String(error));
    }
    return { premium, support };
}

function drawGiveawayWinners(giveaway, entrantIds, requestedCount = giveaway.winnerCount) {
    const records = uniqueIds(entrantIds).map((id) => {
        const bonuses = giveaway.entryBonuses?.[id] || {};
        return { id, tickets: 1 + Number(Boolean(bonuses.premium)) + Number(Boolean(bonuses.support)) };
    });
    const winners = [];
    const count = Math.min(Math.max(0, Number(requestedCount) || 0), records.length);
    while (winners.length < count && records.length) {
        const totalTickets = records.reduce((sum, record) => sum + record.tickets, 0);
        const draw = randomInt(totalTickets);
        let remaining = draw;
        const index = records.findIndex((record) => (remaining -= record.tickets) < 0);
        winners.push(records.splice(index < 0 ? records.length - 1 : index, 1)[0].id);
    }
    return winners;
}

async function getGiveawayEntrantIds(client, giveaway, message = null) {
    const stored = uniqueEntrantIds(giveaway);
    if (stored.length || Array.isArray(giveaway.entries)) return stored;
    let giveawayMessage = message;
    if (!giveawayMessage) {
        const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
        giveawayMessage = channel ? await channel.messages.fetch(giveaway.messageId).catch(() => null) : null;
    }
    if (!giveawayMessage) return [];
    const reaction = giveawayMessage.reactions.cache.find((item) => item.emoji.id === "1535203898485112862");
    const users = reaction ? await reaction.users.fetch().catch(() => new Map()) : new Map();
    return [...users.values()].filter((user) => !user.bot).map((user) => user.id);
}

async function fetchGiveawayMessage(client, giveaway) {
    const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
    const message = channel ? await channel.messages.fetch(giveaway.messageId).catch(() => null) : null;
    return { channel, message };
}

async function updateClaimNotice(client, giveaway) {
    const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
    if (!channel) return false;
    let claimMessage = giveaway.claimMessageId
        ? await channel.messages.fetch(giveaway.claimMessageId).catch(() => null)
        : null;
    if (claimMessage) {
        const componentsV2 = Boolean(claimMessage.flags?.has?.(MessageFlags.IsComponentsV2));
        await claimMessage.edit(claimNoticePayload(giveaway, { componentsV2 }));
    } else {
        claimMessage = await channel.send(claimNoticePayload(giveaway));
        giveaway.claimMessageId = claimMessage.id;
        await db.set(`giveaway_${giveaway.messageId}`, giveaway);
    }
    return true;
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
        current.claimedWinners = [];
        current.rerollExcluded = [];
        delete current.remainingMs;
        current.winners = cancelled ? [] : drawGiveawayWinners(current, entrants);

        await db.set(key, current);
        if (giveawayMessage) {
            await giveawayMessage.edit(publicGiveawayPayload(current)).catch((error) => {
                console.warn("GIVEAWAY END MESSAGE UPDATE ERROR:", error?.message || String(error));
            });
        }

        if (!cancelled && current.winners.length && channel) {
            try {
                const claimMessage = await channel.send(claimNoticePayload(current));
                current.claimMessageId = claimMessage.id;
                await db.set(key, current);
            } catch (error) {
                console.warn("GIVEAWAY WINNER NOTICE ERROR:", error?.message || String(error));
            }
        }
        return { ok: true, cancelled, winners: current.winners, giveaway: current };
    } finally {
        finalizingGiveaways.delete(messageId);
    }
}

async function claimGiveaway(client, messageId, userId) {
    const key = `giveaway_${messageId}`;
    const giveaway = await db.get(key);
    if (!giveaway || !giveaway.ended || giveaway.cancelled) return { ok: false, reason: "inactive" };
    const winners = uniqueIds(giveaway.winners);
    if (!winners.includes(userId)) return { ok: false, reason: "not-winner" };
    giveaway.claimedWinners = uniqueIds(giveaway.claimedWinners);
    if (giveaway.claimedWinners.includes(userId)) return { ok: false, reason: "already-claimed" };
    giveaway.claimedWinners.push(userId);
    await db.set(key, giveaway);
    await updateClaimNotice(client, giveaway).catch((error) => {
        console.warn("GIVEAWAY CLAIM MESSAGE UPDATE ERROR:", error?.message || String(error));
    });
    return { ok: true, giveaway };
}

async function rerollGiveaway(client, giveaway) {
    const messageId = String(giveaway?.messageId || "");
    const key = `giveaway_${messageId}`;
    const current = await db.get(key);
    if (!current || !current.ended || current.cancelled) return { ok: false, reason: "inactive" };

    const entrants = await getGiveawayEntrantIds(client, current);
    const winners = uniqueIds(current.winners);
    const claimed = new Set(uniqueIds(current.claimedWinners));
    let slot = winners.findIndex((id) => !claimed.has(id));
    if (slot < 0 && winners.length) slot = winners.length - 1;

    const winnerSet = new Set(winners);
    const rerollExcluded = new Set(uniqueIds(current.rerollExcluded));
    const candidates = entrants.filter((id) => !winnerSet.has(id) && !rerollExcluded.has(id));
    if (!candidates.length) return { ok: false, reason: "no-alternative" };

    const replacement = drawGiveawayWinners(current, candidates, 1)[0];
    const replacedWinner = slot >= 0 ? winners[slot] : null;
    if (slot >= 0) winners[slot] = replacement;
    else winners.push(replacement);
    current.winners = winners;
    if (replacedWinner) {
        claimed.delete(replacedWinner);
        rerollExcluded.add(replacedWinner);
    }
    current.claimedWinners = [...claimed].filter((id) => winners.includes(id));
    current.rerollExcluded = [...rerollExcluded];
    await db.set(key, current);
    await updateClaimNotice(client, current).catch((error) => {
        console.warn("GIVEAWAY REROLL MESSAGE UPDATE ERROR:", error?.message || String(error));
    });
    const { channel } = await fetchGiveawayMessage(client, current);
    if (channel) {
        await channel.send({
            content: winnerAnnouncementContent(current),
            allowedMentions: winnerAllowedMentions(current)
        }).catch((error) => console.warn("GIVEAWAY REROLL NOTICE ERROR:", error?.message || String(error)));
    }
    return { ok: true, giveaway: current, winner: replacement };
}

async function updateGiveawayMessage(client, giveaway) {
    const { message } = await fetchGiveawayMessage(client, giveaway);
    if (!message) return false;
    await message.edit(publicGiveawayPayload(giveaway));
    return true;
}

async function setGiveawayPaused(client, giveaway, shouldPause) {
    const key = `giveaway_${giveaway?.messageId || ""}`;
    const current = await db.get(key);
    if (!current || current.ended || current.cancelled) return { ok: false, reason: "inactive" };

    const paused = Boolean(shouldPause);
    if (Boolean(current.paused) === paused) {
        return { ok: false, reason: paused ? "already-paused" : "not-paused", giveaway: current };
    }

    if (paused) {
        current.remainingMs = Math.max(0, Number(current.endTime) - Date.now());
        current.paused = true;
    } else {
        current.endTime = Date.now() + Math.max(1000, Number(current.remainingMs) || 0);
        current.paused = false;
        delete current.remainingMs;
    }

    await db.set(key, current);
    await updateGiveawayMessage(client, current).catch((error) => {
        console.warn("GIVEAWAY PAUSE MESSAGE UPDATE ERROR:", error?.message || String(error));
    });
    return { ok: true, giveaway: current };
}

module.exports = {
    GIVEAWAY_COLOR,
    componentsV2Payload,
    publicGiveawayPayload,
    privatePayload,
    canManageGiveawayMessage,
    entrantsPayload,
    entrantsPageModal,
    managePayload,
    cancelConfirmationPayload,
    claimNoticePayload,
    uniqueEntrantIds,
    getEntryBonuses,
    drawGiveawayWinners,
    getGiveawayEntrantIds,
    finishGiveaway,
    claimGiveaway,
    rerollGiveaway,
    updateGiveawayMessage,
    setGiveawayPaused
};
