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
            const claimCount = entries.filter(entry =>
                typeof entry.id === "string" &&
                entry.id.startsWith(CLAIM_PREFIX) &&
                entry.value &&
                entry.value.badge === "christmas"
            ).length;

            const embed = new EmbedBuilder()
                .setColor(0xD3D3D3)
                .setTitle("🎄 Christmas 2026 Badge Statistics")
                .setDescription(`**Total claims:** ${claimCount.toLocaleString("en-US")}\n\nCounts unique users with a recorded Christmas 2026 badge claim.`)
                .setFooter({ text: "Fare · Owner statistics" });

            return interaction.editReply({ embeds: [embed] });
        } catch (error) {
            console.error("[CHRISTMAS BADGE STATS]", error);
            return interaction.editReply("Couldn't read the Christmas badge claim records. Check the database connection and logs.");
        }
    }
};
