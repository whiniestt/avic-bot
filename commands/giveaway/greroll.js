const { PermissionFlagsBits } = require("discord.js");
const db = require(process.cwd() + "/database");
const { componentsV2Payload, rerollGiveaway } = require("../../utils/giveaway");

module.exports = {
    name: "greroll",
    aliases: ["giveawayreroll"],

    async execute(message, args) {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply(componentsV2Payload("You need **Manage Server** permission to reroll giveaways."));
        }

        const messageId = args[0];
        if (!messageId) {
            return message.reply(componentsV2Payload("-# ⋆ giveaway\n## Reroll a giveaway\nUsage: `,greroll <message id>`"));
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild.id || !giveaway.ended || giveaway.cancelled) {
            return message.reply(componentsV2Payload("That giveaway has not ended, was cancelled, or does not exist in this server."));
        }

        const result = await rerollGiveaway(message.client, giveaway);
        if (!result.ok) {
            const text = result.reason === "all-claimed"
                ? "All current winners have already claimed their prizes."
                : result.reason === "no-alternative"
                    ? "There are no different entrants available to reroll."
                    : "That giveaway cannot be rerolled.";
            return message.reply(componentsV2Payload(text));
        }

        return message.reply(componentsV2Payload("Giveaway rerolled successfully."));
    }
};
