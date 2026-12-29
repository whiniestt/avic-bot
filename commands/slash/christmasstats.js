const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const db = require("../../database");
const { isBotOwner } = require("../../utils/entitlements");

const CLAIM_PREFIX = "seasonal_badge_christmas_";

module.exports = {
    data: new SlashCommandBuilder()
        .setName("christmasstats")
        .setDescription("View the total number of Christmas 2026 badge claims."),

    async execute(interaction) {
        if (!isBotOwner(interaction.user.id)) {
            return interaction.reply({
                content: "Only a Fare bot owner can use this command.",
                ephemeral: true
            });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            const entries = await db.all();
            const claims = entries.filter(entry =>
                typeof entry.id === "string" &&
                entry.id.startsWith(CLAIM_PREFIX) &&
                entry.value &&
                entry.value.badge === "christmas"
            );

            const claimCount = claims.length;
            const listedClaims = claims.slice(0, 100);
            const users = await Promise.all(listedClaims.map(async entry => {
                const userId = entry.id.slice(CLAIM_PREFIX.length);
                try {
                    const user = await interaction.client.users.fetch(userId);
                    const tag = user.tag && user.tag !== user.username ? user.tag : user.username;
                    return `• ${user.username} — ${tag}`;
                } catch {
                    return `• Unknown user — ID: ${userId}`;
                }
            }));

            let description = `**Total claims:** ${claimCount.toLocaleString("en-US")}\\n\\n**Claimants**\\n`;
            let shown = 0;
            for (const line of users) {
                if ((description + line + "\\n").length > 3900) break;
                description += line + "\\n";
                shown++;
            }
            if (shown < claimCount) {
                description += `\\n…and ${(claimCount - shown).toLocaleString("en-US")} more claimant(s) not displayed.`;
            }

            const embed = new EmbedBuilder()
                .setColor(0xD3D3D3)
                .setTitle("🎄 Christmas 2026 Badge Statistics")
                .setDescription(description.trimEnd())
                .setFooter({ text: "Fare · Owner statistics · Names are shown as plain text (no pings)" });

            return interaction.editReply({ embeds: [embed] });
        } catch (error) {
            console.error("[CHRISTMAS BADGE STATS]", error);
            return interaction.editReply("Couldn't read the Christmas badge claim records. Check the database connection and logs.");
        }
    }
};
