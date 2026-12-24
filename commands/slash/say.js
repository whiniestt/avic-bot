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

        await interaction.deferReply({ ephemeral: true });

        try {
            await interaction.channel.send({
                content: text,
                allowedMentions: { parse: [] }
            });

            await interaction.editReply({ content: "Sent." });
        } catch (error) {
            console.error("Slash say command error:", error);
            await interaction.editReply({
                content: "I couldn't send that message here. Check my channel permissions."
            });
        }
    }
};
