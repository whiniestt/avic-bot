const { SlashCommandBuilder } = require("discord.js");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("say")
        .setDescription("Make Fare send a message.")
        .addStringOption(option =>
            option
                .setName("message")
                .setDescription("The message Fare should send.")
                .setRequired(true)
                .setMaxLength(2000)
        ),

    async execute(interaction) {
        const text = interaction.options.getString("message", true);

        await interaction.reply({
            content: text,
            allowedMentions: { parse: [] }
        });
    }
};
