const db = require(process.cwd() + "/database");
const { componentsV2Payload, canManageGiveawayMessage, finishGiveaway } = require("../../utils/giveaway");

module.exports = {
    name: "gend",
    aliases: ["giveawayend"],

    async execute(message, args) {
        const messageId = args[0];
        if (!messageId) {
            return message.reply(componentsV2Payload("-# ⋆ giveaway\n## End a giveaway\nUsage: `,gend <message id>`"));
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild?.id || giveaway.ended || giveaway.cancelled) {
            return message.reply(componentsV2Payload("No active giveaway found with that message ID in this server."));
        }
        if (!canManageGiveawayMessage(message, giveaway)) {
            return message.reply(componentsV2Payload("Only the host or someone with **Manage Server** can manage this giveaway."));
        }

        const result = await finishGiveaway(message.client, giveaway);
        if (!result.ok) {
            return message.reply(componentsV2Payload("That giveaway is already being ended or is no longer active."));
        }

        return message.reply(componentsV2Payload(result.winners.length
            ? "Giveaway ended successfully. Use `,greroll <message id>` to reroll if another entrant is available."
            : "Giveaway ended — no valid entries were found."));
    }
};
