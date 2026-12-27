const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");
const db = require("../../database");

const SUPPORT_INVITE = "rgvaneUnDe";
const EXPIRES_AT = Date.parse("2026-12-29T13:34:00Z"); // 29 Dec, 2026 19:04 IST

module.exports = {
    data: new SlashCommandBuilder()
        .setName("christmas2026")
        .setDescription("Claim the limited Christmas 2026 seasonal badge."),

    async execute(interaction, client) {
        await interaction.deferReply({ ephemeral: true });

        if (Date.now() >= EXPIRES_AT) {
            return interaction.editReply("The Christmas 2026 badge event has ended. This seasonal badge can no longer be claimed.");
        }

        const existing = await db.get(`seasonal_badge_christmas_${interaction.user.id}`);
        if (existing) {
            return interaction.editReply("You already own the **Christmas 2026** badge. Check it in your Fare profile.");
        }

        const embed = new EmbedBuilder()
            .setColor(0xD3D3D3)
            .setTitle("🎄 Christmas 2026 Badge")
            .setDescription("Claim the limited Christmas 2026 badge before the event ends.\n\n**Requirement**\n• Join the Fare Support Server.\n\nThe event closes <t:1798551240:R>.")
            .setFooter({ text: "One claim per user · Seasonal badge" });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId("claim_christmas_2026")
                .setLabel("Claim Badge")
                .setStyle(ButtonStyle.Success)
                .setEmoji("🎄")
        );

        await interaction.editReply({ embeds: [embed], components: [row] });
        const prompt = await interaction.fetchReply();
        const collector = prompt.createMessageComponentCollector({
            time: Math.max(1000, EXPIRES_AT - Date.now())
        });

        collector.on("collect", async buttonInteraction => {
            if (buttonInteraction.customId !== "claim_christmas_2026") return;

            if (Date.now() >= EXPIRES_AT) {
                return buttonInteraction.update({
                    content: "The Christmas 2026 badge event has ended.",
                    embeds: [],
                    components: []
                });
            }

            try {
                const alreadyClaimed = await db.get(`seasonal_badge_christmas_${buttonInteraction.user.id}`);
                if (alreadyClaimed) {
                    return buttonInteraction.reply({
                        content: "You already own the **Christmas 2026** badge.",
                        ephemeral: true
                    });
                }

                const invite = await client.fetchInvite(SUPPORT_INVITE);
                const supportGuildId = invite.guild?.id;
                if (!supportGuildId || !client.guilds.cache.has(supportGuildId)) {
                    return buttonInteraction.reply({
                        content: "I can't verify your support-server membership right now. Please try again later.",
                        ephemeral: true
                    });
                }

                const supportGuild = client.guilds.cache.get(supportGuildId);
                const member = await supportGuild.members.fetch(buttonInteraction.user.id).catch(() => null);
                if (!member) {
                    return buttonInteraction.reply({
                        content: "You must join the [Fare Support Server](https://discord.gg/rgvaneUnDe) before claiming this badge. After joining, run **/christmas2026** again.",
                        ephemeral: true
                    });
                }

                await db.set(`seasonal_badge_christmas_${buttonInteraction.user.id}`, {
                    claimedAt: Date.now(),
                    badge: "christmas"
                });

                return buttonInteraction.update({
                    embeds: [new EmbedBuilder()
                        .setColor(0x57F287)
                        .setTitle("🎄 Christmas 2026 Badge Claimed!")
                        .setDescription("The **Christmas 2026** badge has been added to your Fare profile.")],
                    components: []
                });
            } catch (error) {
                console.error("[CHRISTMAS 2026 BADGE CLAIM]", error);
                return buttonInteraction.reply({
                    content: "Something went wrong while checking your eligibility. Please try again later.",
                    ephemeral: true
                });
            }
        });

        collector.on("end", async () => {
            if (Date.now() < EXPIRES_AT) return;
            await prompt.edit({ components: [] }).catch(() => {});
        });
    }
};
