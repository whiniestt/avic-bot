const { SlashCommandBuilder } = require("discord.js");
const { executeGiveawaySlash } = require("../../utils/giveawaySlashAdapter");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("gend")
        .setDescription("End an active giveaway now.")
        .addStringOption(option => option
            .setName("message_id")
            .setDescription("The giveaway message ID.")
            .setRequired(true)),

    async execute(interaction) {
        const messageId = interaction.options.getString("message_id");
        return executeGiveawaySlash("gend", interaction, [messageId]);
    }
};
