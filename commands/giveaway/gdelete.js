const { PermissionFlagsBits } = require("discord.js");
const db = require(process.cwd() + "/database");
const { componentsV2Payload } = require("../../utils/giveaway");

module.exports = {
    name: "gdelete",
    aliases: ["giveawaydelete", "gcancel"],

    async execute(message, args) {
        if (!message.member?.permissions.has(PermissionFlagsBits.ManageGuild)) {
            return message.reply(componentsV2Payload("You need **Manage Server** permission to delete giveaways."));
        }

        const messageId = args[0];
        if (!messageId) {
            return message.reply(componentsV2Payload("-# ⋆ giveaway\n## Delete a giveaway\nUsage: `,gdelete <message id>`"));
        }

        const giveaway = await db.get(`giveaway_${messageId}`);
        if (!giveaway || giveaway.guildId !== message.guild.id) {
            return message.reply(componentsV2Payload("No giveaway found with that message ID in this server."));
        }

        const channel = await message.guild.channels.fetch(giveaway.channelId).catch(() => null);
        if (channel) {
            const giveawayMessage = await channel.messages.fetch(giveaway.messageId).catch(() => null);
            if (giveawayMessage) await giveawayMessage.delete().catch(() => {});
        }

        await db.delete(`giveaway_${messageId}`);
        return message.reply(componentsV2Payload(`Giveaway for **${giveaway.prize}** has been deleted.`));
    }
};
