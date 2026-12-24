const db = require("../database");

const key = (guildId) => `voicemaster_${guildId}`;

async function getConfig(guildId) {
  const saved = (await db.get(key(guildId))) || {};
  return {
    categoryId: saved.categoryId || null,
    generatorIds: Array.isArray(saved.generatorIds) ? saved.generatorIds : [],
    interfaceChannelId: saved.interfaceChannelId || null,
    interfaceMessageId: saved.interfaceMessageId || null,
    channels: saved.channels && typeof saved.channels === "object" ? saved.channels : {}
  };
}

async function saveConfig(guildId, config) {
  await db.set(key(guildId), config);
}

function isVoiceChannel(channel) {
  return channel && (channel.type === 2 || channel.type === 13);
}

async function getOwnedChannel(member, config) {
  const state = member.voice;
  if (!state?.channelId) return null;
  const record = config.channels?.[state.channelId];
  if (!record || record.ownerId !== member.id) return null;
  return member.guild.channels.cache.get(state.channelId) || null;
}

function parseId(value) {
  return value?.match(/\d{17,20}/)?.[0] || null;
}

module.exports = { getConfig, saveConfig, isVoiceChannel, getOwnedChannel, parseId };
