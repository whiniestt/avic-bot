const { SlashCommandBuilder, EmbedBuilder } = require("discord.js");
const { PermissionFlagsBits } = require("discord.js");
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
        .setName("premiumstatus")
        .setDescription("Check a Premium entitlement.")
        .addStringOption(option =>
            option
                .setName("type")
                .setDescription("Choose which Premium status to check.")
                .setRequired(true)
                .addChoices(
                    { name: "User Premium", value: "user" },
                    { name: "Server Premium", value: "server" },
                    { name: "No Prefix", value: "noprefix" }
                )
        ),

    async execute(interaction) {
        const type = interaction.options.getString("type");

        if (type === "server") {
            if (!interaction.guild) {
                return interaction.reply({
                    content: "Use this option inside a server.",
                    ephemeral: true
                });
            }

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

        if (type === "user") {
            const grant = await db.get(`premium_${interaction.user.id}`);
            const embed = new EmbedBuilder()
                .setColor(COLOR)
                .setTitle("Fare • User Premium Status")
                .setDescription(`**Account:** <@${interaction.user.id}>\n**Status:** ${getStatus(grant)}`)
                .setFooter({ text: "Fare • Entitlements" })
                .setTimestamp();

            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        const [premiumGrant, noPrefixGrant] = await Promise.all([
            db.get(`premium_${interaction.user.id}`),
            db.get(`noprefix_${interaction.user.id}`)
        ]);
        const premiumActive = premiumGrant && (
            premiumGrant.expiresAt === null
            || Number(premiumGrant.expiresAt) > Date.now()
        );
        const noPrefixStatus = premiumActive
            ? "Active · Included with User Premium"
            : getStatus(noPrefixGrant);

        const embed = new EmbedBuilder()
            .setColor(COLOR)
            .setTitle("Fare • No Prefix Status")
            .setDescription(`**Account:** <@${interaction.user.id}>\n**Status:** ${noPrefixStatus}`)
            .setFooter({ text: "Fare • Entitlements" })
            .setTimestamp();

        return interaction.reply({ embeds: [embed], ephemeral: true });
    }
};
