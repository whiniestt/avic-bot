const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");
const db = require("../../database");

const SUPPORT_INVITE = "rgvaneUnDe";
const EXPIRES_AT = Date.parse("2026-12-29T13:34:00Z"); // 29 Dec, 2026 19:04 IST

module.exports = {
    name: "claim",
    aliases: ["christmas", "claimchristmas"],

    async execute(message, args, client) {
        if (Date.now() >= EXPIRES_AT) {
            return message.reply("The Christmas badge event has ended. This seasonal badge can no longer be claimed.");
        }

        const existing = await db.get(`seasonal_badge_christmas_${message.author.id}`);
        if (existing) {
            return message.reply("You already own the **Christmas** badge. Check it in your profile.");
        }

        const embed = new EmbedBuilder()
            .setColor(0xD3D3D3)
            .setTitle("🎄 Christmas Badge")
            .setDescription("Claim the limited Christmas badge before the event ends.\n\n**Requirements**\n• Join the Fare Support Server.\n• Claim it before the event closes <t:1798551240:R>.")
            .setFooter({ text: "One claim per user · Seasonal badge" });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`claim_christmas:${message.author.id}`)
                .setLabel("Claim Badge")
                .setStyle(ButtonStyle.Success)
                .setEmoji("🎄")
        );

        const prompt = await message.reply({ embeds: [embed], components: [row], allowedMentions: { parse: [] } });
        const collector = prompt.createMessageComponentCollector({ time: Math.max(1000, EXPIRES_AT - Date.now()) });

        collector.on("collect", async interaction => {
            if (interaction.customId !== `claim_christmas:${message.author.id}`) return;
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({ content: "This claim button belongs to the person who ran the command.", ephemeral: true });
            }
            if (Date.now() >= EXPIRES_AT) {
                return interaction.update({ content: "The Christmas badge event has ended.", embeds: [], components: [] });
            }

            try {
                const alreadyClaimed = await db.get(`seasonal_badge_christmas_${interaction.user.id}`);
                if (alreadyClaimed) {
                    return interaction.reply({ content: "You already own the Christmas badge.", ephemeral: true });
                }

                const invite = await client.fetchInvite(SUPPORT_INVITE);
                const supportGuildId = invite.guild?.id;
                if (!supportGuildId || !client.guilds.cache.has(supportGuildId)) {
                    return interaction.reply({
                        content: "I can't verify your support-server membership right now. Make sure Fare is in the support server and try again.",
                        ephemeral: true
                    });
                }

                const supportGuild = client.guilds.cache.get(supportGuildId);
                const member = await supportGuild.members.fetch(interaction.user.id).catch(() => null);
                if (!member) {
                    return interaction.reply({
                        content: "Join the [Fare Support Server](https://discord.gg/rgvaneUnDe) first, then press **Claim Badge** again.",
                        ephemeral: true
                    });
                }

                await db.set(`seasonal_badge_christmas_${interaction.user.id}`, {
                    claimedAt: Date.now(),
                    badge: "christmas"
                });

                return interaction.update({
                    embeds: [new EmbedBuilder()
                        .setColor(0x57F287)
                        .setTitle("🎄 Christmas Badge Claimed!")
                        .setDescription("The **Christmas** badge has been added to your profile. Enjoy the seasonal badge!")],
                    components: []
                });
            } catch (error) {
                console.error("[CHRISTMAS BADGE CLAIM]", error);
                return interaction.reply({ content: "Something went wrong while checking your eligibility. Please try again later.", ephemeral: true });
            }
        });

        collector.on("end", async () => {
            if (Date.now() < EXPIRES_AT) return;
            await prompt.edit({ components: [] }).catch(() => {});
        });
    }
};
