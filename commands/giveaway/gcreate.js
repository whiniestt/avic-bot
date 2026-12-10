const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const ms = require("ms");
const db = require(process.cwd() + "/database");
const { GIVEAWAY_COLOR, publicGiveawayPayload } = require("../../utils/giveaway");

module.exports = {
    name: "gcreate",
    aliases: ["giveawaycreate"],

    async execute(message, args) {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("You need **Manage Server** permission to create giveaways.")]
            });
        }

        if (args.length < 3) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setTitle("Giveaway Usage")
                    .setDescription("`,gcreate <duration> <winners> <prize>`\n\n**Example**\n`,gcreate 1h 1 Discord Nitro`")]
            });
        }

        const durationMs = ms(args[0]);
        if (!Number.isFinite(durationMs) || durationMs <= 0) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("Invalid duration. Use a value like `10m`, `1h`, `2d`, or `1w`.")]
            });
        }

        const winnerCount = Number.parseInt(args[1], 10);
        if (!Number.isInteger(winnerCount) || winnerCount < 1) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("Winners must be greater than **0**.")]
            });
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
    }
};
