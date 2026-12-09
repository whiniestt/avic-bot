const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");
const { extractTracks, formatDuration } = require("../utils/music");

async function deleteNowPlaying(queue) {
    const msg = queue.nowPlayingMessage;
    if (!msg) return;

    try {
        await msg.delete();
    } catch {}

    queue.nowPlayingMessage = null;
}

async function sendNowPlaying(client, guildId, track) {
    const queue = client.queues.get(guildId);
    if (!queue) return;

    await deleteNowPlaying(queue);

    const nowPlayingEmbed = new EmbedBuilder()
        .setColor("#FFFFFF")
        .setTitle("Now Playing")
        .setDescription(
            `<:youtube:1545131580090097725> **${track.info?.title || "Unknown track"}**\n\n` +
            `Duration: \`${formatDuration(track.info?.length)}\`\n` +
            `Requested by ${track.requestedBy || "Unknown"}`
        )
        .setFooter({ text: "Fare Music" });

    if (track.info.artworkUrl) nowPlayingEmbed.setThumbnail(track.info.artworkUrl);

    const row1 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("music_previous").setEmoji("<:music_previous:1533525855530258442>").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("music_play").setEmoji("<:pause1:1533532040102674652>").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("music_skip").setEmoji("<:music_next:1533525838337802250>").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("music_queue").setEmoji("<:queue:1545136690790797332>").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("music_stop").setEmoji("<:stop:1545135614117019699>").setStyle(ButtonStyle.Danger)
    );

    const row2 = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("music_loop").setLabel("Loop").setEmoji("<:loop:1533527395246538964>").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("music_shuffle").setLabel("Shuffle").setEmoji("<:shuffle:1545131552504025132>").setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId("music_autoplay").setLabel("Autoplay").setEmoji("<:autoplay:1545133559113580616>").setStyle(ButtonStyle.Secondary)
    );

    const msg = await queue.textChannel.send({
        embeds: [nowPlayingEmbed],
        components: [row1, row2]
    });

    queue.nowPlayingMessage = msg;
}

function isYouTubeTrack(track) {
    const sourceName = String(track?.info?.sourceName || "").toLowerCase();
    const uri = String(track?.info?.uri || "").toLowerCase();
    return sourceName === "youtube" || uri.includes("youtube.com") || uri.includes("youtu.be");
}

async function findSoundCloudFallback(queue, failedTrack) {
    const node = queue.player?.node;
    const info = failedTrack?.info;
    const query = [info?.title, info?.author].filter(Boolean).join(" ").trim();

    if (!node?.rest?.resolve || !query) return null;

    try {
        const result = await node.rest.resolve(`scsearch:${query}`);
        const fallback = extractTracks(result).find((track) =>
            track?.encoded && track?.info && track.encoded !== failedTrack?.encoded
        );

        if (fallback) fallback.requestedBy = failedTrack.requestedBy || "SoundCloud fallback";
        return fallback || null;
    } catch (error) {
        console.warn("MUSIC SOUNDCLOUD FALLBACK ERROR:", JSON.stringify({
            track: info?.title,
            message: error?.message || String(error)
        }));
        return null;
    }
}

async function findAutoplayTrack(queue, previousTrack) {
    const node = queue.player?.node;
    const query = [previousTrack.info?.author, previousTrack.info?.title]
        .filter(Boolean)
        .join(" ")
        .trim();

    if (!node?.rest?.resolve || !query) return null;

    const playedTracks = new Set(
        [previousTrack, ...queue.history]
            .map((track) => track?.encoded)
            .filter(Boolean)
    );
    let nextTrack = null;

    for (const source of ["ytsearch", "scsearch"]) {
        try {
            const result = await node.rest.resolve(`${source}:${query}`);
            nextTrack = extractTracks(result).find((track) =>
                track?.encoded && track?.info && !playedTracks.has(track.encoded)
            );
            if (nextTrack) break;
        } catch (error) {
            console.warn(`MUSIC AUTOPLAY ${source} ERROR:`, error?.message || String(error));
        }
    }

    if (nextTrack) nextTrack.requestedBy = "Fare Autoplay";
    return nextTrack || null;
}

async function playNext(client, guildId, {
    forceAdvance = false,
    trackEncoded = null,
    trySoundCloudFallback = false
} = {}) {
    const queue = client.queues.get(guildId);
    if (!queue) return false;
    if (queue.advancing) {
        if (
            !trackEncoded ||
            trackEncoded !== queue.current?.encoded ||
            trackEncoded === queue.advancingFrom
        ) return false;
        queue.advancePending = true;
        queue.advancePendingForce = Boolean(queue.advancePendingForce || forceAdvance);
        queue.advancePendingSoundCloudFallback = Boolean(
            queue.advancePendingSoundCloudFallback || trySoundCloudFallback
        );
        return false;
    }

    queue.advancing = true;
    queue.advancingFrom = queue.current?.encoded || null;

    try {
        // If looping, replay the same track instead of advancing.
        if (queue.loop && queue.current && !forceAdvance) {
            await queue.player.playTrack({ track: { encoded: queue.current.encoded } });
            return true;
        }

        const previousTrack = queue.current;
        if (trySoundCloudFallback && isYouTubeTrack(previousTrack)) {
            const fallback = await findSoundCloudFallback(queue, previousTrack);
            if (fallback) {
                queue.tracks.unshift(fallback);
                console.info("MUSIC SOUNDCLOUD FALLBACK:", JSON.stringify({
                    failedTrack: previousTrack.info?.title,
                    fallbackTrack: fallback.info?.title
                }));
            } else {
                console.warn("MUSIC SOUNDCLOUD FALLBACK: no matching track found.");
            }
        }

        if (previousTrack) {
            queue.history.push(previousTrack);
            if (queue.history.length > 20) queue.history.shift();
        }

        let track = queue.tracks.shift();
        if (!track && queue.autoplay && previousTrack) {
            try {
                track = await findAutoplayTrack(queue, previousTrack);
            } catch (error) {
                console.error("MUSIC AUTOPLAY ERROR:", error?.message || String(error));
            }
        }

        if (!track) {
            queue.playing = false;
            queue.paused = false;
            queue.current = null;
            await deleteNowPlaying(queue);

            if (!queue.twentyFourSeven) {
                client.queues.delete(guildId);
                try {
                    await client.shoukaku.leaveVoiceChannel(guildId);
                } catch (error) {
                    console.warn("Could not disconnect idle music player:", error?.message || String(error));
                }
            }
            return false;
        }

        queue.playing = true;
        queue.paused = false;
        queue.current = track;
        try {
            await queue.player.playTrack({ track: { encoded: track.encoded } });
        } catch (error) {
            console.error("MUSIC PLAY ERROR:", error?.message || String(error));
            queue.playing = false;
            queue.paused = false;
            queue.current = null;
            queue.tracks.unshift(track);
            return false;
        }

        try {
            await sendNowPlaying(client, guildId, track);
        } catch (error) {
            console.error("MUSIC PANEL ERROR:", error?.message || String(error));
        }
        return true;
    } finally {
        queue.advancing = false;
        queue.advancingFrom = null;
        if (queue.advancePending) {
            const pendingForceAdvance = Boolean(queue.advancePendingForce);
            const pendingSoundCloudFallback = Boolean(queue.advancePendingSoundCloudFallback);
            queue.advancePending = false;
            queue.advancePendingForce = false;
            queue.advancePendingSoundCloudFallback = false;
            queueMicrotask(() => {
                if (client.queues.get(guildId) !== queue) return;
                void playNext(client, guildId, {
                    forceAdvance: pendingForceAdvance,
                    trySoundCloudFallback: pendingSoundCloudFallback
                }).catch((error) => {
                    console.error("MUSIC QUEUE ADVANCE ERROR:", error?.message || String(error));
                });
            });
        }
    }
}

module.exports = { sendNowPlaying, deleteNowPlaying, playNext };
