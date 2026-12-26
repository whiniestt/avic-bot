const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");
module.exports = {
  name: "noprefix",
  aliases: ["no-prefix"],
  description: "Redeem a Fare No Prefix code.",
  async execute(message) {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("fare_ent_open:noprefix").setLabel("No Prefix").setStyle(ButtonStyle.Secondary)
    );
    const embed = new EmbedBuilder().setColor(0x2B2D31).setTitle("Fare No Prefix")
      .setDescription("Use Fare commands without typing the prefix.\n\nPress the button below and enter your code.");
    return message.reply({ embeds: [embed], components: [row] });
  }
};
