'use strict';

const {
    AttachmentBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    ContainerBuilder,
    MediaGalleryBuilder,
    MediaGalleryItemBuilder,
    MessageFlags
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

function buildNowPlayingComponents(queue, track = null) {
    const current = normalizeSong(track || queue?.current);
    if (!current) return [];

    const filterOptions = [
        ['reset', '♻️ Reset', 'Remove every active filter'],
        ['bassboost', '🔊 Bass Boost', 'Punchy, fuller low end'],
        ['superbass', '💥 Super Bass', 'Heavy sub-bass — turn the volume down first'],
        ['nightcore', '⚡ Nightcore', 'Faster and higher pitched'],
        ['vaporwave', '🌴 Vaporwave', 'Slower and lower pitched'],
        ['slowed', '🌙 Slowed', 'Slowed down with a warm, rounded sound'],
        ['lofi', '📻 Lo-Fi', 'Muffled, cozy, study-beats feel'],
        ['8d', '🎧 8D Audio', 'Sound rotates around your head (use headphones)'],
        ['treble', '✨ Treble Boost', 'Brighter, crisper highs'],
        ['soft', '🍃 Soft', 'Gentler, less harsh highs'],
        ['pop', '🎶 Pop', 'Vocal-forward, tuned for pop'],
        ['karaoke', '🎙️ Karaoke', 'Tries to cut the vocals so you can sing along'],
        ['tremolo', '〰️ Tremolo', 'Pulsing volume wobble'],
        ['vibrato', '🎻 Vibrato', 'Pitch wobble, like a shaky violin']
    ];
    const filterRow = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId('music_filters')
            .setPlaceholder(queue.filterPreset ? `Active: ${filterOptions.find(([value]) => value === queue.filterPreset)?.[1]?.replace(/^\\S+\\s/, '') || queue.filterPreset}` : 'Select Filters')
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions(filterOptions.map(([value, label, description]) => ({
                label: label.replace(/^\\S+\\s/, ''),
                value,
                description,
                emoji: label.match(/^\\S+/)?.[0]
            })))
    );
    const playbackRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('music_play').setLabel(queue.paused ? 'Play' : 'Pause').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_skip').setLabel('Skip').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_stop').setLabel('Stop').setStyle(ButtonStyle.Danger)
    );
    const optionsRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('music_loop').setLabel('Loop').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_shuffle').setLabel('Shuffle').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('music_autoplay').setLabel('Autoplay').setStyle(ButtonStyle.Secondary)
    );

    const container = new ContainerBuilder()
        .setAccentColor(0x29292F)
        .addMediaGalleryComponents(
            new MediaGalleryBuilder().addItems(
                new MediaGalleryItemBuilder().setURL(`attachment://${CARD_FILENAME}`)
            )
        )
        .addActionRowComponents(filterRow)
        .addActionRowComponents(playbackRow)
        .addActionRowComponents(optionsRow);

    return [container];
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
                components: buildNowPlayingComponents(queue, current),
                flags: MessageFlags.IsComponentsV2,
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



    const card = await renderMusicCard(queue, current);
    queue.nowPlayingMessage = await channel.send({
        components: buildNowPlayingComponents(queue, current),
        flags: MessageFlags.IsComponentsV2,
        files: [new AttachmentBuilder(card, { name: CARD_FILENAME })],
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
    buildNowPlayingComponents,
    CARD_FILENAME,
    playNext
};
