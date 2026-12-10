const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const db = require(process.cwd() + "/database");
const {
    GIVEAWAY_COLOR,
    getGiveawayEntrantIds,
    drawGiveawayWinners
} = require("../../utils/giveaway");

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
        if (!giveaway || !giveaway.ended || giveaway.cancelled || giveaway.guildId !== message.guild.id) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("That giveaway has not ended, was cancelled, or does not exist in this server.")]
            });
        }

        const entrants = await getGiveawayEntrantIds(message.client, giveaway);
        const winner = drawGiveawayWinners(giveaway, entrants, 1)[0];
        if (!winner) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("No valid entries to reroll from.")]
            });
        }

        await db.set(`giveaway_${messageId}.winners`, [winner]);
        const channel = await message.guild.channels.fetch(giveaway.channelId).catch(() => null);
        if (channel) {
            await channel.send({
                content: `New winner for **${giveaway.prize}**: <@${winner}>! Hosted by <@${giveaway.hostId}>.`,
                allowedMentions: { users: [winner], parse: [] }
            });
        }

        return message.reply({
            embeds: [new EmbedBuilder()
                .setColor(GIVEAWAY_COLOR)
                .setDescription("Giveaway rerolled successfully.")]
        });
    }
};
