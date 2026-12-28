const { PermissionFlagsBits } = require("discord.js");
const ms = require("ms");
const db = require(process.cwd() + "/database");
const { componentsV2Payload, publicGiveawayPayload } = require("../../utils/giveaway");
const { hasServerPremium } = require("../../utils/entitlements");

module.exports = {
    name: "gcreate",
    aliases: ["giveawaycreate"],

    async execute(message, args) {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply(componentsV2Payload("You need **Manage Server** permission to create giveaways."));
        }

        const serverPremium = await hasServerPremium(message.guild.id);
        const giveawayLimit = serverPremium ? 25 : 10;
        const storedGiveaways = await db.all();
        const activeGiveaways = storedGiveaways.filter(row =>
            String(row.id).startsWith("giveaway_") &&
            row.value?.guildId === message.guild.id &&
            !row.value.ended &&
            !row.value.cancelled
        ).length;

        if (activeGiveaways >= giveawayLimit) {
            return message.reply(componentsV2Payload(
                serverPremium
                    ? "This server has reached its **25 active giveaway** limit."
                    : "This server has reached its **10 active giveaway** limit. Activate Server Premium to increase the limit to **25**."
            ));
        }

        if (args.length < 3) {
            return message.reply(componentsV2Payload([
                "-# ⋆ giveaway",
                "## Create a giveaway",
                "Usage: `,gcreate <duration> <winners> <prize>`",
                "Example: `,gcreate 1h 1 Discord Nitro`"
            ].join("\n")));
        }

        const durationMs = ms(args[0]);
        if (!Number.isFinite(durationMs) || durationMs <= 0) {
            return message.reply(componentsV2Payload("Invalid duration. Use a value like `10m`, `1h`, `2d`, or `1w`."));
        }

        const winnerCount = Number.parseInt(args[1], 10);
        if (!Number.isInteger(winnerCount) || winnerCount < 1) {
            return message.reply(componentsV2Payload("Winners must be greater than **0**."));
        }

        const prize = args.slice(2).join(" ").trim();
        const giveaway = {
            guildId: message.guild.id,
            channelId: message.channel.id,
            messageId: "",
            hostId: message.author.id,
            prize,
            winnerCount,
            endTime: Date.now() + durationMs,
            ended: false,
            cancelled: false,
            paused: false,
            entries: [],
            entryBonuses: {},
            winners: []
        };

        const giveawayMessage = await message.channel.send(publicGiveawayPayload(giveaway));
        giveaway.messageId = giveawayMessage.id;
        await db.set(`giveaway_${giveawayMessage.id}`, giveaway);

        if (typeof message.delete === "function") {
            try {
                await message.delete();
            } catch {
                // Giveaway creation should still succeed if the bot cannot delete the command message.
            }
        }
    }
};
