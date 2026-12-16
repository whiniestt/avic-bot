'use strict';

const path = require('node:path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

const FONT_FAMILY = 'Fare Sans';
const fontFaces = [
    ['DejaVuSans.ttf', 400],
    ['DejaVuSans-Bold.ttf', 700]
];
for (const [file, weight] of fontFaces) {
    const registered = GlobalFonts.registerFromPath(
        path.join(__dirname, 'fonts', file),
        FONT_FAMILY,
        { weight }
    );
    if (!registered) throw new Error(`Could not register Fare music-card font: ${file}`);
}

const WIDTH = 1415;
const HEIGHT = 348;
const ART_SIZE = 292;
const ART_X = 28;
const ART_Y = 28;
const PANEL_RADIUS = 34;
const MAX_ARTWORK_BYTES = 8 * 1024 * 1024;
const ARTWORK_CACHE_LIMIT = 32;
const artworkCache = new Map();

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function formatTime(milliseconds) {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return '0:00';
    const seconds = Math.floor(milliseconds / 1000);
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;
    if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
    return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function fitText(context, value, maxWidth) {
    const text = String(value || '');
    if (context.measureText(text).width <= maxWidth) return text;
    let shortened = text;
    while (shortened.length > 1 && context.measureText(`${shortened}…`).width > maxWidth) {
        shortened = shortened.slice(0, -1);
    }
    return `${shortened}…`;
}

async function getArtwork(url) {
    if (!url) return null;
    let parsed;
    try {
        parsed = new URL(String(url));
    } catch {
        return null;
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;

    const key = parsed.toString();
    const cached = artworkCache.get(key);
    if (cached) {
        artworkCache.delete(key);
        artworkCache.set(key, cached);
        return cached;
    }

    let image = null;
    try {
        const response = await fetch(key, {
            signal: AbortSignal.timeout(6000),
            headers: { 'User-Agent': 'FareMusic/1.0' }
        });
        if (!response.ok) return null;
        const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'].includes(contentType)) return null;
        const declaredSize = Number(response.headers.get('content-length'));
        if (Number.isFinite(declaredSize) && declaredSize > MAX_ARTWORK_BYTES) return null;
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length || bytes.length > MAX_ARTWORK_BYTES) return null;
        image = await loadImage(bytes);
    } catch {
        return null;
    }

    artworkCache.set(key, image);
    if (artworkCache.size > ARTWORK_CACHE_LIMIT) {
        artworkCache.delete(artworkCache.keys().next().value);
    }
    return image;
}

function roundedRect(context, x, y, width, height, radius, fillStyle) {
    context.fillStyle = fillStyle;
    context.beginPath();
    context.roundRect(x, y, width, height, radius);
    context.fill();
}

function drawCover(context, image) {
    context.save();
    context.beginPath();
    context.roundRect(ART_X, ART_Y, ART_SIZE, ART_SIZE, 42);
    context.clip();

    if (image) {
        const scale = Math.max(ART_SIZE / image.width, ART_SIZE / image.height);
        const width = image.width * scale;
        const height = image.height * scale;
        context.drawImage(image, ART_X + (ART_SIZE - width) / 2, ART_Y + (ART_SIZE - height) / 2, width, height);
    } else {
        const coverGradient = context.createLinearGradient(ART_X, ART_Y, ART_X + ART_SIZE, ART_Y + ART_SIZE);
        coverGradient.addColorStop(0, '#693a84');
        coverGradient.addColorStop(1, '#251b31');
        context.fillStyle = coverGradient;
        context.fillRect(ART_X, ART_Y, ART_SIZE, ART_SIZE);
        context.fillStyle = 'rgba(255,255,255,0.9)';
        context.font = '700 104px Arial, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('♫', ART_X + ART_SIZE / 2, ART_Y + ART_SIZE / 2 - 6);
        context.textAlign = 'left';
        context.textBaseline = 'alphabetic';
    }
    context.restore();
}

function drawSpeaker(context, x, centerY, color) {
    context.save();
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x, centerY - 9);
    context.lineTo(x + 10, centerY - 9);
    context.lineTo(x + 24, centerY - 19);
    context.lineTo(x + 24, centerY + 19);
    context.lineTo(x + 10, centerY + 9);
    context.lineTo(x, centerY + 9);
    context.closePath();
    context.fill();

    context.strokeStyle = color;
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x + 32, centerY - 10);
    context.quadraticCurveTo(x + 45, centerY, x + 32, centerY + 10);
    context.moveTo(x + 39, centerY - 17);
    context.quadraticCurveTo(x + 60, centerY, x + 39, centerY + 17);
    context.stroke();
    context.restore();
}

async function renderMusicCard(queue, track = null) {
    const current = track || queue?.current;
    if (!current) throw new Error('Cannot render a music card without a current track.');

    const info = current.info || {};
    const title = String(info.title || current.name || 'Unknown track');
    const artist = String(info.author || current.uploader?.name || 'Unknown artist');
    const artworkUrl = current.thumbnail || info.artworkUrl || null;
    const artwork = await getArtwork(artworkUrl);

    const canvas = createCanvas(WIDTH, HEIGHT);
    const context = canvas.getContext('2d');

    // Use the current track's own cover as the blurred, translucent glass backdrop.
    context.fillStyle = '#09090d';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.save();
    context.beginPath();
    context.roundRect(2, 2, WIDTH - 4, HEIGHT - 4, PANEL_RADIUS);
    context.clip();

    if (artwork) {
        // Overscale the cover so blur never leaves empty edges.
        context.filter = 'blur(30px)';
        const bgScale = Math.max((WIDTH + 100) / artwork.width, (HEIGHT + 100) / artwork.height);
        const bgWidth = artwork.width * bgScale;
        const bgHeight = artwork.height * bgScale;
        context.drawImage(artwork, (WIDTH - bgWidth) / 2, (HEIGHT - bgHeight) / 2, bgWidth, bgHeight);
        context.filter = 'none';
    }

    // Dark glass tint keeps the text readable while preserving the cover's colours.
    const glassTint = context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    glassTint.addColorStop(0, 'rgba(10,10,13,0.56)');
    glassTint.addColorStop(0.42, 'rgba(13,13,18,0.72)');
    glassTint.addColorStop(1, 'rgba(8,9,14,0.78)');
    context.fillStyle = glassTint;
    context.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle light reflection across the glass surface.
    const glassSheen = context.createLinearGradient(0, 0, 0, HEIGHT);
    glassSheen.addColorStop(0, 'rgba(255,255,255,0.10)');
    glassSheen.addColorStop(0.42, 'rgba(255,255,255,0.015)');
    glassSheen.addColorStop(1, 'rgba(255,255,255,0.045)');
    context.fillStyle = glassSheen;
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.restore();

    context.save();
    context.strokeStyle = 'rgba(255,255,255,0.13)';
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(3, 3, WIDTH - 6, HEIGHT - 6, PANEL_RADIUS);
    context.stroke();
    context.restore();

    context.save();
    context.shadowColor = 'rgba(0, 0, 0, 0.48)';
    context.shadowBlur = 26;
    context.shadowOffsetY = 7;
    drawCover(context, artwork);
    context.restore();

    const contentX = 378;
    const maxTextWidth = WIDTH - contentX - 40;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.save();
    context.shadowColor = 'rgba(255,255,255,0.22)';
    context.shadowBlur = 12;
    context.fillStyle = '#FFFFFF';
    context.font = `600 50px Arial, sans-serif`;
    context.fillText(fitText(context, title, maxTextWidth), contentX, 132);
    context.restore();

    context.save();
    context.shadowColor = 'rgba(255,255,255,0.12)';
    context.shadowBlur = 8;
    context.fillStyle = 'rgba(245,242,250,0.88)';
    context.font = `400 30px Arial, sans-serif`;
    context.fillText(fitText(context, artist, maxTextWidth), contentX, 187);
    context.restore();

    const duration = Math.max(0, Number(info.length) || 0);
    const position = Math.max(0, Number(queue?.player?.position) || 0);
    const isLive = Boolean(current.isLive || info.isStream || duration <= 0);
    const progress = isLive ? 0 : clamp(position / duration, 0, 1);
    const barX = contentX;
    const barY = 244;
    const barWidth = 318;
    const barHeight = 24;
    roundedRect(context, barX, barY, barWidth, barHeight, 12, '#38243E');
    if (!isLive && progress > 0) {
        const fillWidth = Math.max(barHeight, barWidth * progress);
        const progressGradient = context.createLinearGradient(barX, barY, barX + fillWidth, barY);
        progressGradient.addColorStop(0, '#7433D8');
        progressGradient.addColorStop(1, '#9A45EE');
        roundedRect(context, barX, barY, Math.min(barWidth, fillWidth), barHeight, 12, progressGradient);
    }

    context.fillStyle = '#E1DEE5';
    context.font = `400 24px "${FONT_FAMILY}"`;
    const timeLabel = isLive ? 'LIVE' : `${formatTime(position)} / ${formatTime(duration)}`;
    context.fillText(timeLabel, barX + barWidth + 16, barY + 21);

    const volume = Math.max(0, Math.round(Number(queue?.volume ?? 100)));
    const visualVolume = clamp(volume / 100, 0, 1);
    const volumeX = 912;
    const volumeY = 244;
    drawSpeaker(context, volumeX, volumeY + barHeight / 2, '#873DFF');

    const volumeBarX = 966;
    const volumeBarWidth = 160;
    roundedRect(context, volumeBarX, volumeY, volumeBarWidth, barHeight, 12, '#30213D');
    if (visualVolume > 0) {
        const filledWidth = Math.max(barHeight, volumeBarWidth * visualVolume);
        const volumeGradient = context.createLinearGradient(volumeBarX, volumeY, volumeBarX + filledWidth, volumeY);
        volumeGradient.addColorStop(0, '#7B35E8');
        volumeGradient.addColorStop(1, '#A241FF');
        roundedRect(context, volumeBarX, volumeY, Math.min(volumeBarWidth, filledWidth), barHeight, 12, volumeGradient);
    }

    context.fillStyle = '#E1DEE5';
    context.font = `400 24px "${FONT_FAMILY}"`;
    context.fillText(`${volume}%`, volumeBarX + volumeBarWidth + 16, volumeY + 21);

    return canvas.toBuffer('image/jpeg', 90);
}

module.exports = { renderMusicCard, formatTime };
