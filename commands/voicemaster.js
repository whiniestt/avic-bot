const {
  ChannelType, PermissionFlagsBits, EmbedBuilder,
  ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");
const {
  getConfig, saveConfig, isVoiceChannel, getOwnedChannel, parseId
} = require("../utils/voiceMaster");

const error = (message, text) => message.reply({
  embeds: [new EmbedBuilder().setColor(0xED4245).setDescription(`❌ ${text}`)]
});
const success = (message, text) => message.reply({
  embeds: [new EmbedBuilder().setColor(0x57F287).setDescription(`✅ ${text}`)]
});
const help = (message) => message.reply({
  embeds: [new EmbedBuilder().setColor(0xD3D3D3).setTitle("VoiceMaster")
    .setDescription([
      "`,voicemaster setup` — create the system",
      "`,voicemaster add <voice channel>` — register a generator",
      "`,voicemaster remove <voice channel>` — remove a generator",
      "`,voicemaster config` — show configuration",
      "`,voicemaster edit <generator> <limit|privacy|category> <value>`",
      "`,voicemaster interface <text channel>` — post controls",
      "`,voicemaster reset` — remove this server's configuration",
      "`,voicemaster lock|unlock|hide|unhide|chatlock|chatunlock`",
      "`,voicemaster limit <0-99>` — set member limit",
      "`,voicemaster rename <name>`",
      "`,voicemaster ban <member>` / `,permit <member>`",
      "`,voicemaster transfer <member>` / `,claim`"
    ].join("\n"))]
});
const panel = () => ({
  content: "## VoiceMaster Interface\n**Button Usage**\n<:rename:1555538605504602235> — **[Rename](https://discord.gg/rgvaneUnDe)** your voice channel\n<:lock:1555538617005248562> — **[Lock](https://discord.gg/rgvaneUnDe)** your voice channel\n<:unlock:1555538618624253965> — **[Unlock](https://discord.gg/rgvaneUnDe)** your voice channel\n<:hide:1555538608419639396> — **[Hide](https://discord.gg/rgvaneUnDe)** your voice channel\n<:unhide:1555538603436671100> — **[Reveal](https://discord.gg/rgvaneUnDe)** your voice channel\n<:limit:1555538620306296872> — **[Limit](https://discord.gg/rgvaneUnDe)** your voice channel user limit\n<:permit:1555538611338870884> — **[Permit](https://discord.gg/rgvaneUnDe)** a user\n<:ban:1555538623653351424> — **[Ban](https://discord.gg/rgvaneUnDe)** a user\n<:chatlock:1582909970536464604> — **[Lock Chat](https://discord.gg/rgvaneUnDe)** in your voice channel\n<:chatunlock:1582909936420003950> — **[Unlock Chat](https://discord.gg/rgvaneUnDe)** in your voice channel\n<:transfer:1555538610088972308> — **[Transfer](https://discord.gg/rgvaneUnDe)** ownership\n<:claim:1555538621698932921> — **[Claim](https://discord.gg/rgvaneUnDe)** ownership\n\n— By [Fare Development](https://discord.gg/rgvaneUnDe)",
  components: [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("vm:rename").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538605504602235", name: "rename" }),
      new ButtonBuilder().setCustomId("vm:lock").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538617005248562", name: "lock" }),
      new ButtonBuilder().setCustomId("vm:unlock").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538618624253965", name: "unlock" }),
      new ButtonBuilder().setCustomId("vm:hide").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538608419639396", name: "hide" }),
      new ButtonBuilder().setCustomId("vm:unhide").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538603436671100", name: "unhide" })
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("vm:limit").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538620306296872", name: "limit" }),
      new ButtonBuilder().setCustomId("vm:permit").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538611338870884", name: "permit" }),
      new ButtonBuilder().setCustomId("vm:ban").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538623653351424", name: "ban" }),
      new ButtonBuilder().setCustomId("vm:chatlock").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1582909970536464604", name: "chatlock" }),
      new ButtonBuilder().setCustomId("vm:chatunlock").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1582909936420003950", name: "chatunlock" })
    ),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("vm:transfer").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538610088972308", name: "transfer" }),
      new ButtonBuilder().setCustomId("vm:claim").setStyle(ButtonStyle.Secondary).setEmoji({ id: "1555538621698932921", name: "claim" })
    )
  ]
});

module.exports = {
  name: "voicemaster",
  aliases: ["vm"],
  async execute(message, args) {
    if (!message.guild) return error(message, "This command only works in a server.");
    const sub = (args[0] || "help").toLowerCase();
    const guild = message.guild;
    const member = message.member;
    const config = await getConfig(guild.id);
    const admin = member.permissions.has(PermissionFlagsBits.ManageChannels);

    if (["setup","add","remove","reset","edit","interface","config"].includes(sub) && !admin) {
      return error(message, "You need **Manage Channels** to manage VoiceMaster setup.");
    }

    if (sub === "help") return help(message);

    if (sub === "setup") {
      if (config.categoryId && guild.channels.cache.has(config.categoryId)) {
        return error(message, "VoiceMaster is already set up. Use `,voicemaster config`.");
      }
      const category = await guild.channels.create({
        name: "VoiceMaster",
        type: ChannelType.GuildCategory
      });
      const generator = await guild.channels.create({
        name: "Join to Create",
        type: ChannelType.GuildVoice,
        parent: category.id,
        userLimit: 0
      });
      config.categoryId = category.id;
      config.generatorIds = [generator.id];
      await saveConfig(guild.id, config);
      return success(message, `Setup complete. Join ${generator} to create a temporary voice channel.`);
    }

    if (sub === "add") {
      const id = parseId(args[1]);
      const channel = id ? await guild.channels.fetch(id).catch(() => null) : null;
      if (!isVoiceChannel(channel)) return error(message, "Provide an existing voice channel mention or ID.");
      if (config.generatorIds.includes(channel.id)) return error(message, "That channel is already a generator.");
      config.generatorIds.push(channel.id);
      await saveConfig(guild.id, config);
      return success(message, `${channel} is now a VoiceMaster generator.`);
    }

    if (sub === "remove") {
      const id = parseId(args[1]);
      if (!id || !config.generatorIds.includes(id)) return error(message, "That channel is not a registered generator.");
      config.generatorIds = config.generatorIds.filter(x => x !== id);
      await saveConfig(guild.id, config);
      return success(message, "Generator removed. Existing temporary channels are not affected.");
    }

    if (sub === "config") {
      const generators = config.generatorIds.map(id => guild.channels.cache.get(id)).filter(Boolean);
      const active = Object.keys(config.channels || {}).filter(id => guild.channels.cache.has(id)).length;
      return message.reply({ embeds: [new EmbedBuilder().setColor(0xD3D3D3).setTitle("VoiceMaster Configuration")
        .addFields(
          { name: "Category", value: config.categoryId ? (guild.channels.cache.get(config.categoryId)?.toString() || "Missing") : "Not set", inline: true },
          { name: "Generators", value: generators.length ? generators.map(c => c.toString()).join("\n") : "None", inline: true },
          { name: "Active temporary channels", value: String(active), inline: true },
          { name: "Interface", value: config.interfaceChannelId ? (guild.channels.cache.get(config.interfaceChannelId)?.toString() || "Missing") : "Not set", inline: true }
        )] });
    }

    if (sub === "reset") {
      for (const channelId of Object.keys(config.channels || {})) {
        const temporary = guild.channels.cache.get(channelId);
        if (temporary) await temporary.delete("VoiceMaster configuration reset").catch(() => {});
      }
      await saveConfig(guild.id, { categoryId: null, generatorIds: [], interfaceChannelId: null, interfaceMessageId: null, channels: {} });
      return success(message, "VoiceMaster configuration reset and managed temporary channels removed. Generator channels and the category were left in place.");
    }

    if (sub === "edit") {
      const generatorId = parseId(args[1]);
      const property = (args[2] || "").toLowerCase();
      const value = args.slice(3).join(" ");
      const generator = generatorId ? await guild.channels.fetch(generatorId).catch(() => null) : null;
      if (!isVoiceChannel(generator) || !config.generatorIds.includes(generator.id)) return error(message, "Provide a registered generator channel.");
      if (property === "limit") {
        const limit = Number(value);
        if (!Number.isInteger(limit) || limit < 0 || limit > 99) return error(message, "Limit must be a whole number from 0 to 99.");
        await generator.setUserLimit(limit);
      } else if (property === "privacy") {
        if (!["public","private"].includes(value.toLowerCase())) return error(message, "Privacy must be public or private.");
        await generator.permissionOverwrites.edit(guild.roles.everyone, {
          ViewChannel: value.toLowerCase() === "public",
          Connect: value.toLowerCase() === "public"
        });
      } else if (property === "category") {
        const categoryId = parseId(value);
        const category = categoryId ? await guild.channels.fetch(categoryId).catch(() => null) : null;
        if (!category || category.type !== ChannelType.GuildCategory) return error(message, "Provide a category mention or ID.");
        await generator.setParent(category.id);
      } else {
        return error(message, "Use `,voicemaster edit <generator> <limit|privacy|category> <value>`.");
      }
      return success(message, `Updated ${property} for ${generator}.`);
    }

    if (sub === "interface") {
      const channelId = parseId(args[1]) || message.channel.id;
      const channel = await guild.channels.fetch(channelId).catch(() => null);
      if (!channel?.isTextBased() || !channel.send) return error(message, "Provide a text channel mention or ID.");
      const sent = await channel.send(panel());
      config.interfaceChannelId = channel.id;
      config.interfaceMessageId = sent.id;
      await saveConfig(guild.id, config);
      return success(message, `VoiceMaster control panel posted in ${channel}.`);
    }

    if (sub === "claim") {
      const channel = member.voice.channel;
      const record = channel && config.channels?.[channel.id];
      if (!record) return error(message, "Join a temporary VoiceMaster channel first.");
      const oldOwner = channel.members.get(record.ownerId);
      if (oldOwner) return error(message, "The current owner is still in the channel; it cannot be claimed.");
      record.ownerId = member.id;
      await channel.permissionOverwrites.edit(member, { ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true });
      await saveConfig(guild.id, config);
      return success(message, `You now own ${channel}.`);
    }

    const channel = await getOwnedChannel(member, config);
    if (!channel) return error(message, "Join a temporary channel you own before using this command.");

    if (sub === "lock" || sub === "unlock") {
      const locked = sub === "lock";
      await channel.permissionOverwrites.edit(guild.roles.everyone, { Connect: !locked });
      return success(message, locked ? "Your channel is locked." : "Your channel is unlocked.");
    }
    if (sub === "hide" || sub === "unhide") {
      const hidden = sub === "hide";
      await channel.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: !hidden, Connect: !hidden });
      await channel.permissionOverwrites.edit(member, { ViewChannel: true, Connect: true });
      return success(message, hidden ? "Your channel is hidden." : "Your channel is visible.");
    }
    if (sub === "chatlock" || sub === "chatunlock") {
      const locked = sub === "chatlock";
      await channel.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: !locked });
      return success(message, locked ? "Chat is locked." : "Chat is unlocked.");
    }
    if (sub === "limit") {
      const limit = Number(args[1]);
      if (!Number.isInteger(limit) || limit < 0 || limit > 99) return error(message, "Use a whole number from 0 to 99. 0 means unlimited.");
      await channel.setUserLimit(limit);
      return success(message, `User limit set to ${limit || "unlimited"}.`);
    }
    if (sub === "rename") {
      const name = args.slice(1).join(" ").trim();
      if (!name || name.length > 100) return error(message, "Provide a channel name (1–100 characters).");
      await channel.setName(name);
      return success(message, "Your temporary channel was renamed.");
    }
    if (sub === "ban" || sub === "permit") {
      const id = parseId(args[1]);
      const target = id ? await guild.members.fetch(id).catch(() => null) : null;
      if (!target) return error(message, "Mention a server member or provide their user ID.");
      if (target.id === member.id || target.user.bot) return error(message, "That member cannot be selected.");
      if (sub === "ban") {
        await channel.permissionOverwrites.edit(target, { Connect: false, ViewChannel: false });
        if (target.voice.channelId === channel.id) await target.voice.disconnect().catch(() => {});
        recordBan(config, channel.id, target.id, true);
      } else {
        await channel.permissionOverwrites.edit(target, { Connect: true, ViewChannel: true });
        recordBan(config, channel.id, target.id, false);
      }
      await saveConfig(guild.id, config);
      return success(message, sub === "ban" ? `${target.user.tag} is banned from your channel.` : `${target.user.tag} can join your channel.`);
    }
    if (sub === "transfer") {
      const id = parseId(args[1]);
      const target = id ? await guild.members.fetch(id).catch(() => null) : null;
      if (!target || target.voice.channelId !== channel.id || target.id === member.id) return error(message, "The new owner must be another member in your temporary channel.");
      config.channels[channel.id].ownerId = target.id;
      await channel.permissionOverwrites.edit(member, { ManageChannels: false, MoveMembers: false });
      await channel.permissionOverwrites.edit(target, { ManageChannels: true, MoveMembers: true, Connect: true, ViewChannel: true });
      await saveConfig(guild.id, config);
      return success(message, `Channel ownership transferred to ${target.user.tag}.`);
    }

    return help(message);
  }
};

function recordBan(config, channelId, userId, banned) {
  const record = config.channels[channelId];
  if (!record) return;
  record.banned = record.banned || [];
  record.banned = banned ? [...new Set([...record.banned, userId])] : record.banned.filter(id => id !== userId);
}
