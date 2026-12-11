const { SlashCommandBuilder } = require("discord.js");
const { executeListCommand, PERMISSIONS } = require("../../utils/listCommands");

const TYPES = [
    ["bots", "List bots in this server."],
    ["admins", "List members with Administrator permission."],
    ["mods", "List members with moderation permissions."],
    ["roles", "List server roles."],
    ["inrole", "List members who have a selected role."],
    ["early", "List members with the Early Supporter badge."],
    ["createdat", "List members sorted by account creation date."],
    ["bans", "List this server's current bans."],
    ["invoice", "Check whether Fare has invoice records to list."],
    ["activedeveloper", "List members with the Active Developer badge."],
    ["bughunters", "List members with a Bug Hunter badge."],
    ["hypesquad", "List members with a HypeSquad badge."],
    ["pending", "List members awaiting membership screening."],
    ["channels", "List channels you can view in this server."],
    ["users", "List human members in this server."],
    ["timeouts", "List members who are currently timed out."],
    ["joinedat", "List members sorted by server join date."],
    ["hasperms", "List members with a selected permission."],
    ["boosters", "List members currently boosting this server."],
    ["emojis", "List custom server emojis."]
];

const data = new SlashCommandBuilder()
    .setName("list")
    .setDescription("List members and information in this server.");

for (const [name, description] of TYPES) {
    data.addSubcommand((subcommand) => {
        subcommand.setName(name).setDescription(description);
        if (name === "inrole") {
            subcommand.addRoleOption((option) => option
                .setName("role")
                .setDescription("The role whose members you want to list.")
                .setRequired(true));
        }
        if (name === "hasperms") {
            subcommand.addStringOption((option) => option
                .setName("permission")
                .setDescription("Select which permission to check.")
                .setRequired(true)
                .addChoices(...Object.entries(PERMISSIONS).map(([value, entry]) => ({
                    name: entry.label,
                    value
                }))));
        }
        return subcommand;
    });
}

module.exports = {
    data,

    async execute(interaction) {
        await interaction.deferReply();
        const subcommand = interaction.options.getSubcommand();
        const role = subcommand === "inrole" ? interaction.options.getRole("role") : null;
        const permission = subcommand === "hasperms" ? interaction.options.getString("permission") : null;
        const member = await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);
        return executeListCommand({
            guild: interaction.guild,
            user: interaction.user,
            member,
            memberPermissions: interaction.memberPermissions,
            reply: (payload) => interaction.editReply(payload)
        }, subcommand, { role, permission });
    }
};
