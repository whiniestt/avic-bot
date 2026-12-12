const activeSessions = new Map();

function startVoiceSession(guildId, userId, startedAt = Date.now()) {
    if (!guildId || !userId) return;

    let guilds = activeSessions.get(userId);
    if (!guilds) {
        guilds = new Map();
        activeSessions.set(userId, guilds);
    }

    if (!guilds.has(guildId)) guilds.set(guildId, startedAt);
}

function getActiveVoiceSeconds(userId, now = Date.now()) {
    const guilds = activeSessions.get(userId);
    if (!guilds) return 0;

    let seconds = 0;
    for (const startedAt of guilds.values()) {
        seconds += Math.max(0, Math.floor((now - startedAt) / 1000));
    }
    return seconds;
}

async function finishVoiceSession(guildId, userId, db) {
    const guilds = activeSessions.get(userId);
    const startedAt = guilds?.get(guildId);
    if (!Number.isFinite(startedAt)) return;

    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    guilds.delete(guildId);
    if (!guilds.size) activeSessions.delete(userId);

    if (elapsedSeconds > 0) {
        try {
            await db.add(`stats.${userId}.voiceSeconds`, elapsedSeconds);
        } catch (error) {
            console.error("VOICE TIME SAVE ERROR:", error?.message || String(error));
        }
    }
}

module.exports = {
    startVoiceSession,
    getActiveVoiceSeconds,
    finishVoiceSession
};
