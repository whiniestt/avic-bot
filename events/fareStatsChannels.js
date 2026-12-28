const { ChannelType, PermissionFlagsBits } = require("discord.js");

const SUPPORT_INVITE = "rgvaneUnDe";
const UPDATE_INTERVAL = 5 * 60 * 1000;

module.exports = client => {
    let updating = false;

    async function updateFareStatsChannels() {
        if (updating || !client.isReady()) return;
        updating = true;

        try {
            const invite = await client.fetchInvite(SUPPORT_INVITE);
            const guildId = invite?.guild?.id;
            if (!guildId) {
                console.error("[FARE STATS CHANNELS] Could not resolve support server invite.");
                return;
            }

            const guild = await client.guilds.fetch(guildId).catch(() => null);
            if (!guild) {
                console.error("[FARE STATS CHANNELS] Bot is not in the support server.");
                return;
            }

            await guild.channels.fetch();

            const users = client.guilds.cache.reduce(
                (total, currentGuild) => total + (currentGuild.memberCount || 0),
                0
            );
            const servers = client.guilds.cache.size;

            const desired = [
                { key: "fare_stats_users", name: `${users.toLocaleString("en-US")} indiv. users` },
                { key: "fare_stats_servers", name: `${servers.toLocaleString("en-US")} servers` }
            ];

            for (const item of desired) {
                let channel = guild.channels.cache.find(
                    current => current.topic === item.key && current.type === ChannelType.GuildStageVoice
                );

                if (!channel) {
                    channel = guild.channels.cache.find(
                        current => current.type === ChannelType.GuildStageVoice && current.name === item.name
                    );
                }

                if (channel) {
                    if (channel.name !== item.name) {
                        await channel.setName(item.name, "Update live Fare network statistics");
                    }
                    continue;
                }

                await guild.channels.create({
                    name: item.name,
                    type: ChannelType.GuildStageVoice,
                    topic: item.key,
                    reason: "Create Fare live statistics stage channel"
                });
            }
        } catch (error) {
            console.error("[FARE STATS CHANNELS] Update failed:", error);
        } finally {
            updating = false;
        }
    }

    client.once("clientReady", () => {
        updateFareStatsChannels();
        setInterval(updateFareStatsChannels, UPDATE_INTERVAL);
    });

    client.on("guildCreate", updateFareStatsChannels);
    client.on("guildDelete", updateFareStatsChannels);
};
