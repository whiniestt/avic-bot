const db = require(process.cwd() + "/database");
const { componentsV2Payload, canManageGiveawayMessage, setGiveawayPaused } = require("../../utils/giveaway");

module.exports = {
    name: "gresume",
    aliases: ["giveawayresume"],

    async execute(message, args) {
        const messageId = args[0];
        if (!messageId) {
            return message.reply(componentsV2Payload("-# ⋆ giveaway\n## Resume a giveaway\nUsage: `,gresume <message id>`"));
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild?.id || giveaway.ended || giveaway.cancelled) {
            return message.reply(componentsV2Payload("No active giveaway found with that message ID in this server."));
        }
        if (!canManageGiveawayMessage(message, giveaway)) {
            return message.reply(componentsV2Payload("Only the host or someone with **Manage Server** can manage this giveaway."));
        }
        if (!giveaway.paused) {
            return message.reply(componentsV2Payload("This giveaway is not paused."));
        }

        const result = await setGiveawayPaused(message.client, giveaway, false);
        if (!result.ok) {
            return message.reply(componentsV2Payload("That giveaway could not be resumed because it is no longer active."));
        }
        return message.reply(componentsV2Payload(`Giveaway **${giveaway.prize}** resumed.`));
    }
};
