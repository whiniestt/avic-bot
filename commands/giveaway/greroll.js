const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const db = require(process.cwd() + "/database");
const { GIVEAWAY_COLOR, rerollGiveaway } = require("../../utils/giveaway");

module.exports = {
    name: "greroll",
    aliases: ["giveawayreroll"],

    async execute(message, args) {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("You need **Manage Server** permission to reroll giveaways.")]
            });
        }

        const messageId = args[0];
        if (!messageId) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setTitle("Giveaway Usage")
                    .setDescription("`,greroll <message id>`")]
            });
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild.id || !giveaway.ended || giveaway.cancelled) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("That giveaway has not ended, was cancelled, or does not exist in this server.")]
            });
        }

        const result = await rerollGiveaway(message.client, giveaway);
        if (!result.ok) {
            const text = result.reason === "all-claimed"
                ? "All current winners have already claimed their prizes."
                : result.reason === "no-alternative"
                    ? "There are no different entrants available to reroll."
                    : "That giveaway cannot be rerolled.";
            return message.reply({
                embeds: [new EmbedBuilder().setColor(GIVEAWAY_COLOR).setDescription(text)]
            });
        }

        return message.reply({
            embeds: [new EmbedBuilder()
                .setColor(GIVEAWAY_COLOR)
                .setDescription("Giveaway rerolled successfully.")]
        });
    }
};
