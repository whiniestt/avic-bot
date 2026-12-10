const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const db = require(process.cwd() + "/database");
const { GIVEAWAY_COLOR, finishGiveaway } = require("../../utils/giveaway");

module.exports = {
    name: "gend",
    aliases: ["giveawayend"],

    async execute(message, args) {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("You need **Manage Server** permission to end giveaways.")]
            });
        }

        const messageId = args[0];
        if (!messageId) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setTitle("Giveaway Usage")
                    .setDescription("`,gend <message id>`")]
            });
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.ended || giveaway.cancelled || giveaway.guildId !== message.guild.id) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("No active giveaway found with that message ID in this server.")]
            });
        }

        const result = await finishGiveaway(message.client, giveaway);
        if (!result.ok) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("That giveaway is already being ended or is no longer active.")]
            });
        }

        return message.reply({
            embeds: [new EmbedBuilder()
                .setColor(GIVEAWAY_COLOR)
                .setDescription(result.winners.length
                    ? "Giveaway ended successfully."
                    : "Giveaway ended — no valid entries were found.")]
        });
    }
};
