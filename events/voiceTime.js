const db = require("../database");
const { startVoiceSession, finishVoiceSession } = require("../utils/voiceTime");

module.exports = (client) => {
    client.on("voiceStateUpdate", async (oldState, newState) => {
        const member = newState.member || oldState.member;
        if (!member || member.user.bot) return;

        const guildId = newState.guild.id;
        const userId = member.id;

        if (!oldState.channelId && newState.channelId) {
            startVoiceSession(guildId, userId);
            return;
        }

        if (oldState.channelId && !newState.channelId) {
            await finishVoiceSession(guildId, userId, db);
        }
    });

    client.once("clientReady", () => {
        const startedAt = Date.now();
        for (const guild of client.guilds.cache.values()) {
            for (const state of guild.voiceStates.cache.values()) {
                const member = state.member;
                if (state.channelId && member && !member.user.bot) {
                    startVoiceSession(guild.id, member.id, startedAt);
                }
            }
        }
    });
};
