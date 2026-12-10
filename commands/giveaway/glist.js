const { EmbedBuilder } = require("discord.js");
const db = require("../../database");
const { GIVEAWAY_COLOR, uniqueEntrantIds } = require("../../utils/giveaway");

module.exports = {
    name: "glist",
    aliases: ["giveawaylist"],

    async execute(message) {
        const all = await db.all();
        const giveaways = all
            .filter((entry) => entry.id.startsWith("giveaway_"))
            .map((entry) => entry.value)
            .filter((giveaway) => giveaway?.guildId === message.guild?.id && !giveaway.ended && !giveaway.cancelled);

        if (!giveaways.length) {
            return message.reply({
                embeds: [new EmbedBuilder()
                    .setColor(GIVEAWAY_COLOR)
                    .setDescription("There are no active giveaways in this server.")]
            });
        }

        const list = giveaways.map((giveaway) => {
            const timing = giveaway.paused
                ? "Paused"
                : `Ends <t:${Math.floor(giveaway.endTime / 1000)}:R>`;
            return `**${giveaway.prize}** — [Jump](https://discord.com/channels/${giveaway.guildId}/${giveaway.channelId}/${giveaway.messageId})\n${timing} · Winners: ${giveaway.winnerCount} · Entered: ${uniqueEntrantIds(giveaway).length} · ID: ${giveaway.messageId}`;
        }).join("\n\n");

        return message.reply({
            embeds: [new EmbedBuilder()
                .setColor(GIVEAWAY_COLOR)
                .setTitle("Active Giveaways")
                .setDescription(list)]
        });
    }
};
