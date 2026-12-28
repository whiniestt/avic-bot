const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const db = require("../../database");
const ent = require("../../utils/entitlements");

const COLOR = 0x2B2D31;
const formatDate = value => value == null ? "Lifetime" : `<t:${Math.floor(Number(value) / 1000)}:F> (<t:${Math.floor(Number(value) / 1000)}:R>)`;

module.exports = {
  data: new SlashCommandBuilder()
    .setName("premiumstatus")
    .setDescription("Check the Premium status of this server and your account."),
  async execute(interaction) {
    if (!interaction.guild) {
      return interaction.reply({ content: "Use this command inside a server to check its Server Premium status.", ephemeral: true });
    }

    const [serverGrant, userGrant, noPrefixGrant] = await Promise.all([
      db.get(`serverpremium_${interaction.guild.id}`),
      db.get(`premium_${interaction.user.id}`),
      db.get(`noprefix_${interaction.user.id}`)
    ]);

    const status = grant => {
      if (!grant || typeof grant !== "object") return { active: false, text: "Not active" };
      if (grant.expiresAt === null) return { active: true, text: "Active · Lifetime" };
      const expiry = Number(grant.expiresAt);
      if (!Number.isFinite(expiry)) return { active: false, text: "Inactive" };
      return expiry > Date.now()
        ? { active: true, text: `Active · Expires ${formatDate(expiry)}` }
        : { active: false, text: `Expired · ${formatDate(expiry)}` };
    };

    const server = status(serverGrant);
    const personal = status(userGrant);
    const noPrefix = personal.active\n      ? { active: true, text: "Active · Included with User Premium" }\n      : status(noPrefixGrant);
    const embed = new EmbedBuilder()
      .setColor(COLOR)
      .setTitle("Fare • Premium Status")
      .setDescription(`**Server:** ${interaction.guild.name}\n**Server Premium:** ${server.text}\n\n**Your Account**\n**User Premium:** ${personal.text}\n**No Prefix:** ${noPrefix.text}`)
      .setFooter({ text: "Fare • Entitlements" })
      .setTimestamp();

    return interaction.reply({ embeds: [embed], ephemeral: true });
  }
};
