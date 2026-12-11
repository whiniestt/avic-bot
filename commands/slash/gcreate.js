const { SlashCommandBuilder } = require("discord.js");
const { executeGiveawaySlash } = require("../../utils/giveawaySlashAdapter");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("gcreate")
        .setDescription("Create a giveaway in this server.")
        .addStringOption(option => option
            .setName("duration")
            .setDescription("How long it should run, such as 10m, 1h, or 2d.")
            .setRequired(true))
        .addIntegerOption(option => option
            .setName("winners")
            .setDescription("Number of winners.")
            .setMinValue(1)
            .setRequired(true))
        .addStringOption(option => option
            .setName("prize")
            .setDescription("What the winner(s) will receive.")
            .setRequired(true)),

    async execute(interaction) {
        const duration = interaction.options.getString("duration");
        const winners = interaction.options.getInteger("winners");
        const prize = interaction.options.getString("prize");
        return executeGiveawaySlash("gcreate", interaction, [duration, String(winners), prize]);
    }
};
