const { SlashCommandBuilder } = require("discord.js");
const { redeemServerPremium } = require("../../utils/entitlementManager");

module.exports = {
  data: new SlashCommandBuilder()
    .setName("serverpremium")
    .setDescription("Activate Server Premium for this server (server owner only).")
    .addStringOption(option => option
      .setName("code")
      .setDescription("Your one-time Server Premium activation code.")
      .setRequired(true)),
  async execute(interaction) {
    return redeemServerPremium(interaction, interaction.options.getString("code"));
  }
};
