const db = require(process.cwd() + "/database");
const { componentsV2Payload, canManageGiveawayMessage, setGiveawayPaused } = require("../../utils/giveaway");

module.exports = {
    name: "gpause",
    aliases: ["giveawaypause"],

    async execute(message, args) {
        const messageId = args[0];
        if (!messageId) {
            return message.reply(componentsV2Payload("-# ⋆ giveaway\n## Pause a giveaway\nUsage: `,gpause <message id>`"));
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild?.id || giveaway.ended || giveaway.cancelled) {
            return message.reply(componentsV2Payload("No active giveaway found with that message ID in this server."));
        }
        if (!canManageGiveawayMessage(message, giveaway)) {
            return message.reply(componentsV2Payload("Only the host or someone with **Manage Server** can manage this giveaway."));
        }
        if (giveaway.paused) {
            return message.reply(componentsV2Payload("This giveaway is already paused. Use `,gresume <message id>` to resume it."));
        }

        const result = await setGiveawayPaused(message.client, giveaway, true);
        if (!result.ok) {
            return message.reply(componentsV2Payload("That giveaway could not be paused because it is no longer active."));
        }
        return message.reply(componentsV2Payload(`Giveaway **${giveaway.prize}** paused.`));
    }
};
