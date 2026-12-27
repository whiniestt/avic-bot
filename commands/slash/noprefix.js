const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("noprefix")
        .setDescription("Redeem a Fare No Prefix code."),
    async execute(interaction) {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("fare_ent_open:noprefix")
                .setLabel("No Prefix")
                .setStyle(ButtonStyle.Secondary),
            new ButtonBuilder()
                .setCustomId(`fare_ent_delete_message:${interaction.user.id}`)
                .setEmoji("<:delete:1533526007112400956>")
                .setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder()
            .setColor(0x2B2D31)
            .setTitle("Fare No Prefix")
            .setDescription("Use Fare commands without typing the prefix.\\n\\nPress the button below and enter your code.\\n\\nWant to purchase your own No Prefix? [Purchase it in our Support Server](https://discord.gg/rgvaneUnDe).");
        return interaction.reply({ embeds: [embed], components: [row] });
    }
};
