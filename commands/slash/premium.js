const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");

module.exports = {
    data: new SlashCommandBuilder()
        .setName("premium")
        .setDescription("Explore and redeem Fare Premium and No Prefix."),
    async execute(interaction) {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("fare_ent_open:premium").setLabel("User Premium").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("fare_ent_server_info").setLabel("Server Premium").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("fare_ent_open:noprefix").setLabel("No Prefix").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("fare_ent_benefits").setLabel("Benefits?").setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`fare_ent_delete_message:${interaction.user.id}`).setEmoji("<:delete:1533526007112400956>").setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder()
            .setColor(0x2B2D31)
            .setTitle("Fare • Premium")
            .setDescription(
                "-# **USER / UNIVERSAL PREMIUM**\nYour personal Premium access follows you across servers.\n\n" +
                "-# **SERVER PREMIUM**\nPremium perks for your server, managed separately from personal access.\n\n" +
                "-# **NO PREFIX**\nUse Fare commands without typing the prefix.\n\n" +
                "-# Choose an option below. Anyone can open the activation form; only the owner of the server ID entered can activate it."
            );
        return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
    }
};
