const { ChannelType, PermissionFlagsBits } = require("discord.js");
const { getConfig, saveConfig, isVoiceChannel } = require("../utils/voiceMaster");
const { buildPanel } = require("../commands/voicemaster");

module.exports = (client) => {
  client.on("voiceStateUpdate", async (oldState, newState) => {
    if (!newState.guild) return;
    const guild = newState.guild;
    const member = newState.member || oldState.member;
    if (!member || member.user.bot) return;

    try {
      const config = await getConfig(guild.id);

      // Join-to-create: clone the generator's basic settings and inherit its category.
      if (newState.channelId && config.generatorIds.includes(newState.channelId)) {
        const generator = newState.channel;
        if (!isVoiceChannel(generator)) return;
        const created = await guild.channels.create({
          name: `${member.user.username}'s channel`.slice(0, 100),
          type: ChannelType.GuildVoice,
          parent: generator.parentId || config.categoryId || undefined,
          bitrate: generator.bitrate,
          userLimit: generator.userLimit || 0,
          permissionOverwrites: [
            ...(generator.permissionOverwrites.cache.has(guild.roles.everyone.id)
              ? [{
                  id: guild.roles.everyone.id,
                  allow: generator.permissionOverwrites.cache.get(guild.roles.everyone.id).allow.bitfield,
                  deny: generator.permissionOverwrites.cache.get(guild.roles.everyone.id).deny.bitfield
                }]
              : [{ id: guild.roles.everyone.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] }]),
            { id: member.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers] }
          ]
        });
        config.channels[created.id] = { ownerId: member.id, banned: [], permitted: [] };
        await saveConfig(guild.id, config);
        await member.voice.setChannel(created).catch(async () => {
          await created.delete().catch(() => {});
          delete config.channels[created.id];
          await saveConfig(guild.id, config);
        });

        // Post the same Components V2 control panel inside the new voice channel's text chat.
        if (guild.channels.cache.has(created.id) && typeof created.send === "function") {
          await created.send(buildPanel()).catch(error => {
            console.error("[VOICEMASTER] Could not post panel in temporary voice channel:", error?.message || error);
          });
        }
      }

      // Delete managed temporary channels when their last member leaves.
      if (oldState.channelId && oldState.channelId !== newState.channelId && config.channels?.[oldState.channelId]) {
        const oldChannel = oldState.channel;
        if (oldChannel && oldChannel.members.size === 0) {
          await oldChannel.delete("VoiceMaster temporary channel became empty").catch(() => {});
          delete config.channels[oldState.channelId];
          await saveConfig(guild.id, config);
        }
      }
    } catch (error) {
      console.error("[VOICEMASTER] voiceStateUpdate:", error?.stack || error);
    }
  });
};
