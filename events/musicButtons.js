'use strict';

const { deleteNowPlaying } = require('./musicPanel');
const { hasServerPremium } = require('../utils/entitlements');

module.exports = (client) => {
    client.on('interactionCreate', async (interaction) => {
        if (!interaction.isButton() && !interaction.isStringSelectMenu()) return;

        const musicButtons = [
            'music_queue',
            'music_filters',
            'music_play',
            'music_previous',
            'music_skip',
            'music_stop',
            'music_loop',
            'music_shuffle',
            'music_autoplay',
            'music_seek_back',
            'music_seek_forward',
            'music_heart'
        ];
        if (!musicButtons.includes(interaction.customId)) return;

        if (!interaction.guild) {
            return interaction.reply({
                content: '<a:spider_cross:1514728338701287640> **__This button can only be used in a server.__**',
                ephemeral: true
            });
        }

        if (!(await hasServerPremium(interaction.guild.id))) {
            return interaction.reply({
                content: 'The Premium Music System is exclusive to **Server Premium** servers. Ask your server owner to activate Server Premium.',
                ephemeral: true
            });
        }

        const queue = client.queues.get(interaction.guild.id);
        const botVoiceChannelId = interaction.guild.members.me?.voice?.channelId;
        const member = await interaction.guild.members.fetch(interaction.user.id).catch(() => null);
        const userVoiceChannelId = member?.voice?.channelId;

        if (!queue || !queue.native || !queue.current) {
            return interaction.reply({
                content: '<a:spider_cross:1514728338701287640> **__Nothing is playing right now.__**',
                ephemeral: true
            });
        }

        if (!botVoiceChannelId) {
            return interaction.reply({
                content: '<a:spider_cross:1514728338701287640> **__Fare is not connected to a voice channel right now.__**',
                ephemeral: true
            });
        }

        if (!userVoiceChannelId || userVoiceChannelId !== botVoiceChannelId) {
            return interaction.reply({
                content: '<a:spider_cross:1514728338701287640> **__Join the same voice channel as Fare to control playback.__**',
                ephemeral: true
            });
        }

        if (queue.native.voiceChannel?.id && queue.native.voiceChannel.id !== botVoiceChannelId) {
            return interaction.reply({
                content: '<a:spider_cross:1514728338701287640> **__The music session is out of sync. Start playback again.__**',
                ephemeral: true
            });
        }

        try {
            if (interaction.isStringSelectMenu() && interaction.customId === 'music_filters') {
                const selected = interaction.values[0];
                if (selected === 'reset') {
                    await queue.player.clearFilters();
                    queue.filterPreset = null;
                    queue.filterEnabled = false;
                    return interaction.reply({ content: '♻️ **All audio filters have been reset.**', ephemeral: true });
                }
                const supported = new Set(['bassboost', 'superbass', 'nightcore', 'vaporwave', 'slowed', 'lofi', '8d', 'treble', 'soft', 'pop', 'karaoke', 'tremolo', 'vibrato']);
                if (!supported.has(selected)) {
                    return interaction.reply({ content: 'That filter is not available.', ephemeral: true });
                }
                await queue.player.clearFilters();
                queue.filterPreset = selected;
                queue.filterEnabled = true;
                await queue.player.setFilters();
                return interaction.reply({ content: `🎧 **${selected === '8d' ? '8D Audio' : selected.replace(/\\b\\w/g, (letter) => letter.toUpperCase())}** enabled.`, ephemeral: true });
            }

            if (interaction.customId === 'music_seek_back' || interaction.customId === 'music_seek_forward') {
                const delta = interaction.customId === 'music_seek_back' ? -10000 : 10000;
                const nextPosition = Math.max(0, queue.player.position + delta);
                await queue.player.seekTo(nextPosition);
                return interaction.reply({ content: delta < 0 ? '⏪ Rewound 10 seconds.' : '⏩ Forwarded 10 seconds.', ephemeral: true });
            }

            if (interaction.customId === 'music_heart') {
                const title = queue.current?.info?.title || queue.current?.name || 'the current track';
                return interaction.reply({ content: `♡ Now playing: **${title}**`, ephemeral: true });
            }

            if (interaction.customId === 'music_previous') {
                if (!queue.native || !queue.history.length) {
                    return interaction.reply({
                        content: '<a:spider_cross:1514728338701287640> **__No previous song.__**',
                        ephemeral: true
                    });
                }
                await queue.native.previous();
                return interaction.reply({
                    content: '<:music_previous:1533525855530258442> Playing previous song.',
                    ephemeral: true
                });
            }

            if (interaction.customId === 'music_play') {
                if (!queue.native || !queue.current) {
                    return interaction.reply({
                        content: '<a:spider_cross:1514728338701287640> **__Nothing is playing right now.__**',
                        ephemeral: true
                    });
                }
                const wasPaused = queue.paused;
                const nextPaused = !wasPaused;
                queue.paused = nextPaused;
                const updatedComponents = interaction.message.components.map((row) => {
                    const rowData = row.toJSON();
                    rowData.components = rowData.components.map((component) => {
                        if (component.custom_id === 'music_play') {
                            return {
                                ...component,
                                // Match the icon to the current state: play while playing, pause while paused.
                                emoji: wasPaused
                                    ? { id: '1582981786269392936', name: 'play' }
                                    : { id: '1582981780841963660', name: 'pause' }
                            };
                        }
                        return component;
                    });
                    return rowData;
                });
                // Update Discord's button immediately; don't wait for the audio player operation.
                await interaction.update({ components: updatedComponents });
                try {
                    await queue.player.setPaused(nextPaused);
                } catch (error) {
                    queue.paused = wasPaused;
                    console.error('MUSIC PAUSE ERROR:', error?.message || String(error));
                    const rollbackComponents = interaction.message.components.map((row) => {
                        const rowData = row.toJSON();
                        rowData.components = rowData.components.map((component) => {
                            if (component.custom_id === 'music_play') {
                                return {
                                    ...component,
                                    emoji: wasPaused
                                        ? { id: '1582981780841963660', name: 'pause' }
                                        : { id: '1582981786269392936', name: 'play' }
                                };
                            }
                            return component;
                        });
                        return rowData;
                    });
                    await interaction.message.edit({ components: rollbackComponents }).catch(() => undefined);
                }
                return;
            }

            if (interaction.customId === 'music_skip') {
                if (!queue.native) return interaction.reply({ content: '<a:spider_cross:1514728338701287640> **__Nothing is playing right now.__**', ephemeral: true });
                await queue.player.stopTrack();
                return interaction.reply({
                    content: '<:music_next:1533525838337802250> **__Skipped.__**',
                    ephemeral: true
                });
            }

            if (interaction.customId === 'music_queue') {
                if (!queue.tracks.length) {
                    return interaction.reply({
                        content: '<:queue:1545136690790797332> **__Queue is empty.__**',
                        ephemeral: true
                    });
                }
                const list = queue.tracks
                    .slice(0, 10)
                    .map((track, index) => `${index + 1}. **${track.info?.title || track.name || 'Unknown track'}**`)
                    .join('\\n');
                return interaction.reply({
                    content: `<:queue:1545136690790797332> **Queue**\\n\\n${list}`,
                    ephemeral: true
                });
            }

            if (interaction.customId === 'music_stop') {
                await deleteNowPlaying(queue);
                if (queue.native) await queue.native.stop().catch(() => undefined);
                await Promise.resolve(client.musicEngine?.distube.voices.leave(interaction.guild.id)).catch(() => undefined);
                client.queues.delete(interaction.guild.id);
                return;
            }

            if (interaction.customId === 'music_loop') {
                queue.loop = !queue.loop;
                return interaction.reply({
                    content: queue.loop
                        ? '<:loop:1533527395246538964> **__Track loop enabled.__**'
                        : '<:loop:1533527395246538964> **__Loop disabled.__**',
                    ephemeral: true
                });
            }

            if (interaction.customId === 'music_shuffle') {
                if (queue.tracks.length < 2) {
                    return interaction.reply({
                        content: '<a:spider_cross:1514728338701287640> **__Not enough songs to shuffle.__**',
                        ephemeral: true
                    });
                }
                for (let i = queue.tracks.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [queue.tracks[i], queue.tracks[j]] = [queue.tracks[j], queue.tracks[i]];
                }
                return interaction.reply({
                    content: '<:shuffle:1545131552504025132> **__Queue shuffled.__**',
                    ephemeral: true
                });
            }

            if (interaction.customId === 'music_autoplay') {
                queue.autoplay = !queue.autoplay;
                return interaction.reply({
                    content: queue.autoplay
                        ? '<:autoplay:1545133559113580616> **__Autoplay enabled.__**'
                        : '<:autoplay:1545133559113580616> **__Autoplay disabled.__**',
                    ephemeral: true
                });
            }
        } catch (error) {
            console.error('MUSIC BUTTON ERROR:', error?.stack || error?.message || String(error));
            if (!interaction.replied && !interaction.deferred) {
                await interaction.reply({
                    content: '<a:spider_cross:1514728338701287640> **__Something went wrong.__**',
                    ephemeral: true
                });
            }
        }
    });
};
