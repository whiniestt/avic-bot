const { SlashCommandBuilder } = require("discord.js");
const { executeGiveawaySlash } = require("../../utils/giveawaySlashAdapter");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("greroll")
        .setDescription("Choose a new winner for an ended giveaway.")
        .addStringOption(option => option
            .setName("message_id")
            .setDescription("The ended giveaway message ID.")
            .setRequired(true)),

    async execute(interaction) {
        const messageId = interaction.options.getString("message_id");
        return executeGiveawaySlash("greroll", interaction, [messageId]);
    }
};
