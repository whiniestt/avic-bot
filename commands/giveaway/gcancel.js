const db = require(process.cwd() + "/database");
const { componentsV2Payload, canManageGiveawayMessage, cancelConfirmationPayload } = require("../../utils/giveaway");

module.exports = {
    name: "gcancel",
    aliases: ["giveawaycancel"],

    async execute(message, args) {
        const messageId = args[0];
        if (!messageId) {
            return message.reply(componentsV2Payload("-# ⋆ giveaway\n## Cancel a giveaway\nUsage: `,gcancel <message id>`\nCancellation asks for confirmation and does not pick winners."));
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild?.id || giveaway.ended || giveaway.cancelled) {
            return message.reply(componentsV2Payload("No active giveaway found with that message ID in this server."));
        }
        if (!canManageGiveawayMessage(message, giveaway)) {
            return message.reply(componentsV2Payload("Only the host or someone with **Manage Server** can manage this giveaway."));
        }

        return message.reply(cancelConfirmationPayload(giveaway, messageId, {
            ephemeral: false,
            customIdPrefix: "giveaway_command_cancel"
        }));
    }
};
