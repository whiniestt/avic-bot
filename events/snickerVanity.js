const { ActivityType } = require("discord.js");

const CHANNEL_ID = "1577504769596072078";
const ROLE_ID = "1577505028602859660";
const VANITY_PATTERN = /(?:https?:\/\/)?(?:www\.)?(?:dc\.gg|discord\.gg)\/snicker\b/i;

function hasSnickerVanity(presence) {
    return Boolean(presence?.activities?.some(activity =>
        activity.type === ActivityType.Custom &&
        typeof activity.state === "string" &&
        VANITY_PATTERN.test(activity.state)
    ));
}

module.exports = (client) => {
    client.on("presenceUpdate", async (oldPresence, newPresence) => {
        try {
            const member = newPresence?.member;
            if (!member || member.user.bot || !member.guild) return;

            const hadVanity = hasSnickerVanity(oldPresence);
            const hasVanity = hasSnickerVanity(newPresence);
            if (hadVanity === hasVanity) return;

            const role = member.guild.roles.cache.get(ROLE_ID);
            const channel = member.guild.channels.cache.get(CHANNEL_ID);
            if (!role || !channel?.isTextBased() || !channel.send) {
                console.warn("[SNICKER VANITY] Configured role or channel is unavailable.");
                return;
            }

            const hasRole = member.roles.cache.has(ROLE_ID);

            if (hasVanity && !hasRole) {
                await member.roles.add(role, "Added Snicker vanity to custom status");
                await channel.send({
                    content:
                        "__Thanks for repping__ **Snicker**!\n\n" +
                        `${member} is now wearing **server vanity** and received Perks! ♡\n\n` +
                        "୨୧ **Supporter perks** <:white_bow:1570760514982912033>\n" +
                        " <:arrow_ss:1570761770862116894>  **Image perms**\n\n" +
                        "*Perks are removed when you remove the tag <:mm_sad:1560346874307936351>*",
                    allowedMentions: { users: [member.id], roles: [], parse: [] }
                });
            } else if (!hasVanity && hasRole) {
                await member.roles.remove(role, "Removed Snicker vanity from custom status");
                await channel.send({
                    content:
                        "**Snicker** __Vanity Removed__ ᥫ᭡\n\n" +
                        `${member}, you've removed the **Server Vanity** from your profile, so your **supporter perks** have been revoked. **♡**\n\n` +
                        "**୨୧ Your Snicker supporter** privileges are no longer __active__.\n\n" +
                        "<:mm_sad:1560346874307936351>  **Wear the Snicker Vanity again to get your perks back!**",
                    allowedMentions: { users: [member.id], roles: [], parse: [] }
                });
            }
        } catch (error) {
            console.error("[SNICKER VANITY] Error:", error?.stack || error);
        }
    });
};
