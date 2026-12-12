'use strict';

const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { formatDuration } = require('../utils/music');
const { normalizeSong } = require('../music-engine/queue');

async function deleteNowPlaying(queue) {
    const message = queue?.nowPlayingMessage;
    if (!message) return;
    try {
        await message.delete();
    } catch {}
    queue.nowPlayingMessage = null;
}

async function sendNowPlaying(client, guildId, track = null) {
    const queue = client.queues.get(guildId);
    if (!queue) return;
    const current = normalizeSong(track || queue.current);
    if (!current) return;

    await deleteNowPlaying(queue);
    const info = current.info;
    const nowPlayingEmbed = new EmbedBuilder()
        .setColor('#FFFFFF')
        .setTitle('Now Playing')
        .setDescription(
            `<:youtube:1545131580090097725> **${info?.title || 'Unknown track'}**\n\n` +
            `Duration: \`${current.isLive ? 'Live' : formatDuration(info?.length)}\`\n` +
            `Requested by ${current.requestedBy || 'Unknown'}`
        )
        .setFooter({ text: 'Fare Music' });

    if (current.thumbnail || info?.artworkUrl) nowPlayingEmbed.setThumbnail(current.thumbnail || info.artworkUrl);

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('music_previous').setEmoji('<:music_previous:1533525855530258442>').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_play').setEmoji('<:pause1:1533532040102674652>').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_skip').setEmoji('<:music_next:1533525838337802250>').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_queue').setEmoji('<:queue:1545136690790797332>').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_stop').setEmoji('<:stop:1545135614117019699>').setStyle(ButtonStyle.Danger)
    );
    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('music_loop').setLabel('Loop').setEmoji('<:loop:1533527395246538964>').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_shuffle').setLabel('Shuffle').setEmoji('<:shuffle:1545131552504025132>').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_autoplay').setLabel('Autoplay').setEmoji('<:autoplay:1545133559113580616>').setStyle(ButtonStyle.Secondary)
    );

    const channel = queue.textChannel;
    if (!channel?.isTextBased?.()) return;
    queue.nowPlayingMessage = await channel.send({ embeds: [nowPlayingEmbed], components: [row1, row2] });
}

// Kept as a small compatibility helper for any old music-only caller; normal advancement
// is now owned by DisTube, not a manually-managed Lavalink player.
async function playNext(client, guildId) {
    const queue = client.queues.get(guildId);
    if (!queue?.native) return false;
    await queue.native.skip();
    return true;
}

module.exports = { sendNowPlaying, deleteNowPlaying, playNext };
