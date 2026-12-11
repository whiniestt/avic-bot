const { SlashCommandBuilder } = require("discord.js");
const { executeGiveawaySlash } = require("../../utils/giveawaySlashAdapter");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("glist")
        .setDescription("List this server's active giveaways."),

    async execute(interaction) {
        return executeGiveawaySlash("glist", interaction);
    }
};
