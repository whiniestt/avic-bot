'use strict';

const {
    EmbedBuilder,
    AttachmentBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require('discord.js');
const { formatDuration } = require('../utils/music');
const { normalizeSong } = require('../music-engine/queue');
const { renderMusicCard } = require('../utils/musicCard');

const PROGRESS_REFRESH_MS = 15_000;
const CARD_FILENAME = 'fare-now-playing.jpg';

function progressBar(position, duration, width = 18) {
    if (!duration || duration <= 0) return '';
    const ratio = Math.max(0, Math.min(1, position / duration));
    const filled = Math.min(width, Math.floor(ratio * width));
    return `${'▰'.repeat(filled)}${'▱'.repeat(width - filled)}`;
}

function formatElapsed(milliseconds) {
    return milliseconds <= 0 ? '0:00' : formatDuration(milliseconds);
}

function buildNowPlayingEmbed(queue, track = null) {
    const current = normalizeSong(track || queue?.current);
    if (!current) return null;

    const info = current.info || {};
    const duration = Math.max(0, Number(info.length) || 0);
    const rawPosition = Math.max(0, Number(queue?.player?.position) || 0);
    const position = duration ? Math.min(rawPosition, duration) : rawPosition;
    const isLive = Boolean(current.isLive || info.isStream || duration <= 0);
    const artist = info.author || current.uploader?.name || 'Unknown artist';
    const volume = Math.max(0, Math.round(Number(queue?.volume ?? 100)));
    const volumeFill = Math.min(10, Math.round(Math.min(volume, 100) / 10));
    const volumeBar = `${'▰'.repeat(volumeFill)}${'▱'.repeat(10 - volumeFill)}`;

    const playbackLine = isLive
        ? '🔴 **LIVE**'
        : `\`${progressBar(position, duration)}\`  \`${formatElapsed(position)} / ${formatDuration(duration)}\``;

    const embed = new EmbedBuilder()
        .setColor('#FFFFFF')
        .setAuthor({ name: 'NOW PLAYING' })
        .setTitle(String(info.title || current.name || 'Unknown track').slice(0, 256))
        .setDescription(
            `**${String(artist).slice(0, 256)}**\n\n` +
            `${playbackLine}\n` +
            `🔊 \`${volumeBar}\` **${volume}%**\n\n` +
            `Requested by ${current.requestedBy || 'Unknown'}`
        )
        .setFooter({ text: 'Fare Music' });

    return embed.setImage(`attachment://${CARD_FILENAME}`);
}

async function deleteNowPlaying(queue) {
    if (queue?.nowPlayingTimer) {
        clearInterval(queue.nowPlayingTimer);
        queue.nowPlayingTimer = null;
    }

    const message = queue?.nowPlayingMessage;
    if (!message) return;
    try {
        await message.delete();
    } catch {}
    queue.nowPlayingMessage = null;
}

function startProgressRefresh(queue) {
    if (queue.nowPlayingTimer) clearInterval(queue.nowPlayingTimer);
    queue.nowPlayingTimer = setInterval(async () => {
        const message = queue.nowPlayingMessage;
        const current = normalizeSong(queue.current);
        if (!message || !current) {
            clearInterval(queue.nowPlayingTimer);
            queue.nowPlayingTimer = null;
            return;
        }

        try {
            const card = await renderMusicCard(queue, current);
            await message.edit({
                embeds: [buildNowPlayingEmbed(queue, current)],
                attachments: [],
                files: [new AttachmentBuilder(card, { name: CARD_FILENAME })]
            });
        } catch (error) {
            clearInterval(queue.nowPlayingTimer);
            queue.nowPlayingTimer = null;
            console.warn('Could not refresh Fare music progress:', error?.message || String(error));
        }
    }, PROGRESS_REFRESH_MS);
    queue.nowPlayingTimer.unref?.();
}

async function sendNowPlaying(client, guildId, track = null) {
    const queue = client.queues.get(guildId);
    if (!queue) return;
    const current = normalizeSong(track || queue.current);
    if (!current) return;

    await deleteNowPlaying(queue);
    const channel = queue.textChannel;
    if (!channel?.isTextBased?.()) return;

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

    const card = await renderMusicCard(queue, current);
    queue.nowPlayingMessage = await channel.send({
        embeds: [buildNowPlayingEmbed(queue, current)],
        files: [new AttachmentBuilder(card, { name: CARD_FILENAME })],
        components: [row1, row2]
    });
    startProgressRefresh(queue);
}

// Kept as a small compatibility helper for any old music-only caller; normal advancement
// is now owned by DisTube, not a manually-managed Lavalink player.
async function playNext(client, guildId) {
    const queue = client.queues.get(guildId);
    if (!queue?.native) return false;
    await queue.native.skip();
    return true;
}

module.exports = {
    sendNowPlaying,
    deleteNowPlaying,
    buildNowPlayingEmbed,
    CARD_FILENAME,
    playNext
};
