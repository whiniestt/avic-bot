const { SlashCommandBuilder } = require("discord.js");
const { executeGiveawaySlash } = require("../../utils/giveawaySlashAdapter");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("gpause")
        .setDescription("Pause an active giveaway.")
        .addStringOption(option => option
            .setName("message_id")
            .setDescription("The giveaway message ID.")
            .setRequired(true)),

    async execute(interaction) {
        const messageId = interaction.options.getString("message_id");
        return executeGiveawaySlash("gpause", interaction, [messageId]);
    }
};
