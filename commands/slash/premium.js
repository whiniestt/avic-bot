const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require("discord.js");
const db = require("../../database");

const COLOR = 0x2B2D31;
const formatDate = value => value == null ? "Lifetime" : `<t:${Math.floor(Number(value) / 1000)}:F> (<t:${Math.floor(Number(value) / 1000)}:R>)`;

module.exports = {
    data: new SlashCommandBuilder()
        .setName("premium")
        .setDescription("Explore Fare Premium and check your status.")
        .addSubcommand(subcommand =>
            subcommand
                .setName("status")
                .setDescription("Check this server's and your account's Premium status.")
        ),
    async execute(interaction) {
        if (interaction.options.getSubcommand(false) === "status") {
            if (!interaction.guild) {
                return interaction.reply({ content: "Use this command inside a server to check its Server Premium status.", ephemeral: true });
            }

            const [serverGrant, userGrant, noPrefixGrant] = await Promise.all([
                db.get(`serverpremium_${interaction.guild.id}`),
                db.get(`premium_${interaction.user.id}`),
                db.get(`noprefix_${interaction.user.id}`)
            ]);

            const status = grant => {
                if (!grant || typeof grant !== "object") return { active: false, text: "Not active" };
                if (grant.expiresAt === null) return { active: true, text: "Active · Lifetime" };
                const expiry = Number(grant.expiresAt);
                if (!Number.isFinite(expiry)) return { active: false, text: "Inactive" };
                return expiry > Date.now()
                    ? { active: true, text: `Active · Expires ${formatDate(expiry)}` }
                    : { active: false, text: `Expired · ${formatDate(expiry)}` };
            };

            const server = status(serverGrant);
            const personal = status(userGrant);
            const noPrefix = personal.active
                ? { active: true, text: "Active · Included with User Premium" }
                : status(noPrefixGrant);

            const embed = new EmbedBuilder()
                .setColor(COLOR)
                .setTitle("Fare • Premium Status")
                .setDescription(`**Server:** ${interaction.guild.name}\n**Server Premium:** ${server.text}\n\n**Your Account**\n**User Premium:** ${personal.text}\n**No Prefix:** ${noPrefix.text}`)
                .setFooter({ text: "Fare • Entitlements" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId("fare_ent_open:premium").setLabel("User Premium").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("fare_ent_server_info").setLabel("Server Premium").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("fare_ent_open:noprefix").setLabel("No Prefix").setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId("fare_ent_benefits").setLabel("Benefits").setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(`fare_ent_delete_message:${interaction.user.id}`).setEmoji("<:delete:1533526007112400956>").setStyle(ButtonStyle.Secondary)
        );
        const embed = new EmbedBuilder()
            .setColor(COLOR)
            .setTitle("Fare • Premium")
            .setDescription(
                "-# **USER / UNIVERSAL PREMIUM**\nYour personal Premium access follows you across servers.\n\n" +
                "-# **SERVER PREMIUM**\nPremium perks for your server, managed separately from personal access.\n\n" +
                "-# **NO PREFIX**\nUse Fare commands without typing the prefix.\n\n" +
                "-# Choose an option below. Anyone can open the activation form; only the owner of the server ID entered can activate it."
            );
        return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
    }
};
