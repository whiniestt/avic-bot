const { SlashCommandBuilder } = require("discord.js");
const helpCommand = require("../general/help");
const db = require("../../database");

const DEFAULT_PREFIX = ",";

module.exports = {
    data: new SlashCommandBuilder()
        .setName("help")
        .setDescription("Open Fare's interactive help menu."),

    async execute(interaction, client) {
        const savedPrefixes = interaction.guildId
            ? await db.get(`server_prefixes_${interaction.guildId}`)
            : null;
        const prefixes = Array.isArray(savedPrefixes) && savedPrefixes.length
            ? [...savedPrefixes]
            : [DEFAULT_PREFIX];
        const usedPrefix = prefixes.sort((a, b) => b.length - a.length)[0];

        const message = {
            author: interaction.user,
            guild: interaction.guild,
            content: `${usedPrefix}help`,
            reply: async (payload) => {
                await interaction.reply({ ...payload, withResponse: true });
                return interaction.fetchReply();
            }
        };

        return helpCommand.execute(message, [], client);
    }
};
