const { EmbedBuilder } = require("discord.js");
const { getConfig, saveConfig, getOwnedChannel } = require("../utils/voiceMaster");

module.exports = (client) => {
  client.on("interactionCreate", async (interaction) => {
    if (!interaction.isButton() || !interaction.customId.startsWith("vm:")) return;
    if (!interaction.guild || !interaction.member) return interaction.reply({ content: "This control only works in a server.", ephemeral: true });

    try {
      const config = await getConfig(interaction.guildId);
      const action = interaction.customId.slice(3);
      const member = await interaction.guild.members.fetch(interaction.user.id);
      const channel = await getOwnedChannel(member, config);

      if (action === "claim") {
        const current = member.voice.channel;
        const record = current && config.channels?.[current.id];
        if (!record) return interaction.reply({ content: "Join a temporary VoiceMaster channel first.", ephemeral: true });
        if (current.members.has(record.ownerId)) return interaction.reply({ content: "The current owner is still in the channel.", ephemeral: true });
        record.ownerId = member.id;
        await current.permissionOverwrites.edit(member, { ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true });
        await saveConfig(interaction.guildId, config);
        return interaction.reply({ content: "You now own this temporary channel.", ephemeral: true });
      }

      if (!channel) return interaction.reply({ content: "Join a temporary channel you own first.", ephemeral: true });
      const everyone = interaction.guild.roles.everyone;
      if (action === "lock" || action === "unlock") {
        await channel.permissionOverwrites.edit(everyone, { Connect: action === "unlock" });
      } else if (action === "hide" || action === "unhide") {
        const visible = action === "unhide";
        await channel.permissionOverwrites.edit(everyone, { ViewChannel: visible, Connect: visible });
        await channel.permissionOverwrites.edit(member, { ViewChannel: true, Connect: true });
      } else {
        return interaction.reply({ content: "Unknown VoiceMaster control.", ephemeral: true });
      }
      return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x57F287).setDescription(`Updated your channel: **${action}**.`)], ephemeral: true });
    } catch (error) {
      console.error("[VOICEMASTER] button:", error?.stack || error);
      const payload = { content: "VoiceMaster could not complete that action. Check the bot's channel permissions.", ephemeral: true };
      if (interaction.deferred || interaction.replied) return interaction.followUp(payload).catch(() => {});
      return interaction.reply(payload).catch(() => {});
    }
  });
};
