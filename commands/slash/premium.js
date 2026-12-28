const {
    SlashCommandBuilder,
    SlashCommandSubcommandGroupBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    PermissionFlagsBits
} = require("discord.js");
const db = require("../../database");

const COLOR = 0x2B2D31;
const formatDate = value => value == null
    ? "Lifetime"
    : `<t:${Math.floor(Number(value) / 1000)}:F> (<t:${Math.floor(Number(value) / 1000)}:R>)`;

const getStatus = grant => {
    if (!grant || typeof grant !== "object") return "Not active";
    if (grant.expiresAt === null) return "Active · Lifetime";
    const expiry = Number(grant.expiresAt);
    if (!Number.isFinite(expiry)) return "Inactive";
    return expiry > Date.now()
        ? `Active · Expires ${formatDate(expiry)}`
        : `Expired · ${formatDate(expiry)}`;
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName("premium")
        .setDescription("Explore Fare Premium and check individual Premium statuses.")
        .addSubcommand(subcommand =>
            subcommand
                .setName("shop")
                .setDescription("View Fare Premium plans and redemption options.")
        )
        .addSubcommandGroup(group =>
            group
                .setName("status")
                .setDescription("Check an individual Premium entitlement.")
                .addSubcommand(subcommand =>
                    subcommand.setName("user").setDescription("Check your User Premium status.")
                )
                .addSubcommand(subcommand =>
                    subcommand.setName("server").setDescription("Check this server's Server Premium status.")
                )
                .addSubcommand(subcommand =>
                    subcommand.setName("noprefix").setDescription("Check your No Prefix status.")
                )
        ),

    async execute(interaction) {
        const group = interaction.options.getSubcommandGroup(false);
        const subcommand = interaction.options.getSubcommand(false);

        if (group === "status") {
            if (!interaction.guild) {
                return interaction.reply({
                    content: "Use this status command inside a server.",
                    ephemeral: true
                });
            }

            if (subcommand === "server") {
                const canView = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)
                    || interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);

                if (!canView) {
                    return interaction.reply({
                        content: "You need **Manage Server** or **Administrator** permission to view Server Premium status.",
                        ephemeral: true
                    });
                }

                const grant = await db.get(`serverpremium_${interaction.guild.id}`);
                const embed = new EmbedBuilder()
                    .setColor(COLOR)
                    .setTitle("Fare • Server Premium Status")
                    .setDescription(`**Server:** ${interaction.guild.name}\n**Status:** ${getStatus(grant)}`)
                    .setFooter({ text: "Fare • Entitlements" })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            if (subcommand === "user") {
                const grant = await db.get(`premium_${interaction.user.id}`);
                const embed = new EmbedBuilder()
                    .setColor(COLOR)
                    .setTitle("Fare • User Premium Status")
                    .setDescription(`**Account:** <@${interaction.user.id}>\n**Status:** ${getStatus(grant)}`)
                    .setFooter({ text: "Fare • Entitlements" })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed], ephemeral: true });
            }

            if (subcommand === "noprefix") {
                const [premiumGrant, noPrefixGrant] = await Promise.all([
                    db.get(`premium_${interaction.user.id}`),
                    db.get(`noprefix_${interaction.user.id}`)
                ]);
                const premiumActive = premiumGrant && (
                    premiumGrant.expiresAt === null
                    || Number(premiumGrant.expiresAt) > Date.now()
                );
                const status = premiumActive
                    ? "Active · Included with User Premium"
                    : getStatus(noPrefixGrant);

                const embed = new EmbedBuilder()
                    .setColor(COLOR)
                    .setTitle("Fare • No Prefix Status")
                    .setDescription(`**Account:** <@${interaction.user.id}>\n**Status:** ${status}`)
                    .setFooter({ text: "Fare • Entitlements" })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed], ephemeral: true });
            }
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
