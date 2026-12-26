const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("premium")
        .setDescription("Redeem a Fare Premium code."),
    async execute(interaction) {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("fare_ent_open:premium")
                .setLabel("Premium")
                .setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder()
            .setColor(0x2B2D31)
            .setTitle("Fare Premium")
            .setDescription("Unlock Premium features with a redemption code.\n\nPress the button below and enter your code.");
        return interaction.reply({ embeds: [embed], components: [row] });
    }
};
