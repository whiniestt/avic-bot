const db = require("../../database");
const { componentsV2Payload, uniqueEntrantIds } = require("../../utils/giveaway");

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
            return message.reply(componentsV2Payload("-# ⋆ giveaways\n## Active Giveaways\nThere are no active giveaways in this server."));
        }

        const list = giveaways.map((giveaway) => {
            const timing = giveaway.paused
                ? "Paused"
                : `Ends <t:${Math.floor(giveaway.endTime / 1000)}:R>`;
            return `**${giveaway.prize}** — [Jump](https://discord.com/channels/${giveaway.guildId}/${giveaway.channelId}/${giveaway.messageId})\n${timing} · Winners: ${giveaway.winnerCount} · Entered: ${uniqueEntrantIds(giveaway).length} · ID: ${giveaway.messageId}`;
        }).join("\n\n");
        const clippedList = list.length > 3500 ? `${list.slice(0, 3450)}\n…and more giveaways` : list;

        return message.reply(componentsV2Payload(`-# ⋆ giveaways\n## Active Giveaways\n${clippedList}`));
    }
};
