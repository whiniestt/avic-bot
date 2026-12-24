const {
  EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle,
  ActionRowBuilder
} = require("discord.js");
const { getConfig, saveConfig, getOwnedChannel } = require("../utils/voiceMaster");

const EMOJI_ACTIONS = new Set(["rename","limit","permit","ban","transfer"]);

module.exports = (client) => {
  client.on("interactionCreate", async (interaction) => {
    if (interaction.isButton() && interaction.customId.startsWith("vm:")) {
      const action = interaction.customId.slice(3);
      try {
        if (EMOJI_ACTIONS.has(action)) {
          const prompts = {
            rename: ["New channel name", "name", "Enter a name (max 100 characters).", TextInputStyle.Short],
            limit: ["User limit", "value", "Enter 0–99. Use 0 for unlimited.", TextInputStyle.Short],
            permit: ["Member ID", "value", "Enter the server member's ID.", TextInputStyle.Short],
            ban: ["Member ID", "value", "Enter the server member's ID.", TextInputStyle.Short],
            transfer: ["New owner's ID", "value", "They must be in your temporary channel.", TextInputStyle.Short]
          };
          const [title,id,placeholder,style] = prompts[action];
          const modal = new ModalBuilder().setCustomId(`vm:modal:${action}`).setTitle(title)
            .addComponents(new ActionRowBuilder().addComponents(
              new TextInputBuilder().setCustomId(id).setLabel(title).setStyle(style).setPlaceholder(placeholder).setRequired(true).setMaxLength(action === "rename" ? 100 : 20)
            ));
          return interaction.showModal(modal);
        }
        return runAction(interaction, action);
      } catch (error) {
        console.error("[VOICEMASTER] button:", error?.stack || error);
        const payload = { content: "VoiceMaster could not complete that action. Check the bot's channel permissions.", ephemeral: true };
        if (interaction.deferred || interaction.replied) return interaction.followUp(payload).catch(() => {});
        return interaction.reply(payload).catch(() => {});
      }
    }

    if (interaction.isModalSubmit() && interaction.customId.startsWith("vm:modal:")) {
      const action = interaction.customId.slice("vm:modal:".length);
      const value = interaction.fields.getTextInputValue(action === "rename" ? "name" : "value").trim();
      return runAction(interaction, action, value);
    }
  });
};

async function runAction(interaction, action, value) {
  if (!interaction.guild) return interaction.reply({ content: "This control only works in a server.", ephemeral: true });
  try {
    const config = await getConfig(interaction.guildId);
    const member = await interaction.guild.members.fetch(interaction.user.id);
    const current = member.voice.channel;
    const record = current && config.channels?.[current.id];
    if (action === "claim") {
      if (!record) return interaction.reply({ content: "Join a temporary VoiceMaster channel first.", ephemeral: true });
      if (current.members.has(record.ownerId)) return interaction.reply({ content: "The current owner is still in the channel.", ephemeral: true });
      record.ownerId = member.id;
      await current.permissionOverwrites.edit(member, { ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true });
      await saveConfig(interaction.guildId, config);
      return interaction.reply({ content: "You now own this temporary channel.", ephemeral: true });
    }

    const channel = await getOwnedChannel(member, config);
    if (!channel) return interaction.reply({ content: "Join a temporary channel you own first.", ephemeral: true });
    const everyone = interaction.guild.roles.everyone;
    if (action === "lock" || action === "unlock") {
      await channel.permissionOverwrites.edit(everyone, { Connect: action === "unlock" });
    } else if (action === "hide" || action === "unhide") {
      const visible = action === "unhide";
      await channel.permissionOverwrites.edit(everyone, { ViewChannel: visible, Connect: visible });
      await channel.permissionOverwrites.edit(member, { ViewChannel: true, Connect: true });
    } else if (action === "chatlock" || action === "chatunlock") {
      await channel.permissionOverwrites.edit(everyone, { SendMessages: action === "chatunlock" });
    } else if (action === "rename") {
      if (!value || value.length > 100) return interaction.reply({ content: "Channel name must be 1–100 characters.", ephemeral: true });
      await channel.setName(value);
    } else if (action === "limit") {
      const limit = Number(value);
      if (!Number.isInteger(limit) || limit < 0 || limit > 99) return interaction.reply({ content: "Limit must be a whole number from 0 to 99.", ephemeral: true });
      await channel.setUserLimit(limit);
    } else if (["permit","ban"].includes(action)) {
      const id = value.match(/^\d{17,20}$/)?.[0];
      const target = id ? await interaction.guild.members.fetch(id).catch(() => null) : null;
      if (!target || target.id === member.id || target.user.bot) return interaction.reply({ content: "Enter a valid server member ID other than yourself.", ephemeral: true });
      if (action === "ban") {
        await channel.permissionOverwrites.edit(target, { Connect: false, ViewChannel: false });
        if (target.voice.channelId === channel.id) await target.voice.disconnect().catch(() => {});
        record.banned = [...new Set([...(record.banned || []), target.id])];
      } else {
        await channel.permissionOverwrites.edit(target, { Connect: true, ViewChannel: true });
        record.banned = (record.banned || []).filter(id => id !== target.id);
      }
      await saveConfig(interaction.guildId, config);
    } else if (action === "transfer") {
      const id = value.match(/^\d{17,20}$/)?.[0];
      const target = id ? await interaction.guild.members.fetch(id).catch(() => null) : null;
      if (!target || target.voice.channelId !== channel.id || target.id === member.id) return interaction.reply({ content: "The new owner must be another member in your temporary channel.", ephemeral: true });
      record.ownerId = target.id;
      await channel.permissionOverwrites.edit(member, { ManageChannels: false, MoveMembers: false });
      await channel.permissionOverwrites.edit(target, { ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true });
      await saveConfig(interaction.guildId, config);
    } else {
      return interaction.reply({ content: "Unknown VoiceMaster control.", ephemeral: true });
    }
    return interaction.reply({ embeds: [new EmbedBuilder().setColor(0x57F287).setDescription(`Voice channel updated: **${action}**.`)], ephemeral: true });
  } catch (error) {
    console.error("[VOICEMASTER] interaction:", error?.stack || error);
    const payload = { content: "VoiceMaster could not complete that action. Check the bot's channel permissions.", ephemeral: true };
    if (interaction.deferred || interaction.replied) return interaction.followUp(payload).catch(() => {});
    return interaction.reply(payload).catch(() => {});
  }
}
