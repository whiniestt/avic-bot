const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    EmbedBuilder,
    PermissionFlagsBits
} = require("discord.js");
const { isBotOwner } = require("../../utils/entitlements");

const ROLES = [
    "os.exe", ".", "ZEON Barrier [ Z+ ]", "Wall - Bypass", "quarantine", ".",
    "Wall - Bypass 2", "I'm Here", "ZEON", "ZEON WebAPI", "Mythos", "ZEON",
    "Community Leads", "Support Team", "In VC", "Server Booster", "Supporters",
    "Promorters", "Ext.exe", "Log.exe", "Gif.exe", "Vc.exe", "Nick.exe",
    "Dev Vc.exe", "────────────", "Server Bots", "Members", "────────────",
    "Male", "Female", "13 - 17", "18 +", "────────────", "Python Developer",
    "Bot Developer", "Java Developer", "JavaScript Developer", "Sql Developer",
    "Web Developer", "Server Developer", "Explorer", "────────────",
    "Have fun ..!!", "────────────", "Downtime notifier", "Katan^TM", "FUNKY",
    "ZeoN™ Auth", "Presence API", "Lyvo", "Deadpool", "Hinata ~ Chatbot",
    "ZEON WebAPI", "Tip Wallet", "SoundWave", "evelyn", "Quarantined",
    "Verified", "Shield", "ZEON presence", "Zynrax"
];

const LAYOUT = [
    {
        name: "StartUp #Goods",
        channels: [
            ["info", "text"],
            ["announcement", "announcement"],
            ["welcome", "text"],
            ["status", "text"],
            ["giveaways", "text"],
            ["vanity • saves", "text"],
            ["slugyzeon", "announcement"],
            ["mythos", "announcement"]
        ]
    },
    {
        name: "CodeNet Development",
        channels: [["custom-bots", "text"]]
    },
    {
        name: "Lounge",
        channels: [
            ["general", "text"],
            ["commands", "text"],
            ["media", "text"],
            ["off-topic", "text"],
            ["votes", "text"],
            ["feedback", "forum"]
        ]
    },
    {
        name: "Support Desk",
        channels: [
            ["suggestions", "forum"],
            ["setups", "forum"],
            ["reports", "forum"],
            ["tickets", "text"]
        ]
    },
    {
        name: "Voice Channels",
        channels: [
            ["Music !", "voice"],
            ["General VC", "voice"],
            ["General VC 2", "voice"],
            ["General VC 3", "voice"],
            ["AFK / DND", "voice"]
        ]
    },
    {
        name: "VoiceMaster Category",
        channels: [
            ["interface", "text"],
            ["Join to Create", "voice"]
        ]
    }
];

module.exports = {
    name: "serverlayout",
    aliases: ["layoutreset", "cloneserverlayout", "servertemplate"],
    description: "Rebuild the server channels to match the CodeNet layout reference.",
    async execute(message, args, client) {
        if (!message.guild) return message.reply("This command can only be used in a server.");
        if (!isBotOwner(message.author.id)) {
            return message.reply("Only the bot owner can run this command.");
        }

        const guild = message.guild;
        const me = guild.members.me || await guild.members.fetchMe();
        if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) {
            return message.reply("I need the **Manage Channels** permission to rebuild this layout.");
        }
        if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return message.reply("I also need **Manage Roles** permission to create the reference roles.");
        }

        const totalChannels = guild.channels.cache.size;\n        const totalRolesToCreate = ROLES.length;
        const totalToCreate = LAYOUT.reduce((sum, category) => sum + 1 + category.channels.length, 0);
        const dmEmbed = new EmbedBuilder()
            .setColor(0x2B2D31)
            .setTitle("Fare • Server layout rebuild")
            .setDescription(
                `You requested to replace the channel structure in **${guild.name}** with the screenshot layout.\n\n` +
                `**This will permanently delete all ${totalChannels} existing channels and categories**, including ticket channels and their message history.\n\n` +
                `Roles, members, server settings and emojis will remain. Existing channel permissions and category overwrites will not be preserved.\n\n` +
                `Fare will then create **${LAYOUT.length} categories** and **${totalToCreate - LAYOUT.length} channels**.\n\n` +
                "**Nothing happens until you press Confirm below.**"
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`fare_layout_confirm:${guild.id}:${message.author.id}`)
                .setLabel("Delete channels & rebuild")
                .setStyle(ButtonStyle.Danger),
            new ButtonBuilder()
                .setCustomId(`fare_layout_cancel:${guild.id}:${message.author.id}`)
                .setLabel("Cancel")
                .setStyle(ButtonStyle.Secondary)
        );

        let dm;
        try {
            dm = await message.author.send({ embeds: [dmEmbed], components: [row] });
        } catch {
            return message.reply("I couldn't DM you the confirmation. Enable DMs from server members, then run the command again.");
        }

        await message.reply("I've sent you a confirmation in DMs. The server has not been changed.");

        const collector = dm.createMessageComponentCollector({ time: 60_000, max: 1 });
        collector.on("collect", async interaction => {
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({ content: "This confirmation belongs to the command requester.", ephemeral: true });
            }

            if (interaction.customId.startsWith("fare_layout_cancel:")) {
                await interaction.update({ content: "Cancelled. No channels were changed.", embeds: [], components: [] });
                return;
            }

            await interaction.update({
                content: "Confirmed. Rebuilding the server channel structure now…",
                embeds: [],
                components: []
            });

            try {
                // Community servers cannot delete their configured Rules and Community Updates channels.
                // Reuse those channels as the first two text channels in the template.
                const protectedChannels = [
                    guild.rulesChannelId ? guild.channels.cache.get(guild.rulesChannelId) : null,
                    guild.publicUpdatesChannelId ? guild.channels.cache.get(guild.publicUpdatesChannelId) : null
                ].filter((channel, index, list) => channel && list.findIndex(item => item?.id === channel.id) === index);

                const protectedIds = new Set(protectedChannels.map(channel => channel.id));
                const currentChannels = [...guild.channels.cache.values()].sort((a, b) => {
                    const aCategory = a.type === ChannelType.GuildCategory ? 1 : 0;
                    const bCategory = b.type === ChannelType.GuildCategory ? 1 : 0;
                    return aCategory - bCategory;
                });
                for (const channel of currentChannels) {
                    if (protectedIds.has(channel.id)) continue;
                    await channel.delete("Owner-confirmed server layout rebuild");
                }

                const created = [];
                const createdRoles = [];
                const existingRoleNames = new Set(guild.roles.cache.map(role => role.name.toLowerCase()));
                for (const roleName of ROLES) {
                    if (existingRoleNames.has(roleName.toLowerCase())) continue;
                    const role = await guild.roles.create({
                        name: roleName,
                        reason: "Create roles from requested reference role list"
                    });
                    createdRoles.push(role);
                }

                let protectedIndex = 0;
                for (const categoryData of LAYOUT) {
                    const category = await guild.channels.create({
                        name: categoryData.name,
                        type: ChannelType.GuildCategory,
                        reason: "Recreate requested screenshot channel layout"
                    });
                    created.push(category);

                    for (const [name, kind] of categoryData.channels) {
                        let channel;
                        if (kind === "text" && protectedIndex < protectedChannels.length) {
                            channel = protectedChannels[protectedIndex++];
                            await channel.setName(name, "Reuse required Community system channel for template");
                            await channel.setParent(category.id, { lockPermissions: false, reason: "Place required Community channel in template category" });
                        } else {
                            channel = await guild.channels.create({
                                name,
                                type: kind === "voice" ? ChannelType.GuildVoice : kind === "announcement" ? ChannelType.GuildAnnouncement : kind === "forum" ? ChannelType.GuildForum : ChannelType.GuildText,
                                parent: category.id,
                                reason: "Recreate requested screenshot channel layout"
                            });
                        }
                        created.push(channel);
                    }
                }

                await message.author.send(
                    `<:Tick:1514714190500335677> **Layout rebuild complete** in **${guild.name}**. Created ${LAYOUT.length} categories, ${created.length - LAYOUT.length} channels and ${createdRoles.length} new roles (${ROLES.length - createdRoles.length} already existed by name). Channel types: text, announcement, forum and voice. Reused ${protectedChannels.length} required Community channel(s). Review channel permissions and reconnect any ticket/VoiceMaster configuration.`
                );
            } catch (error) {
                console.error("[SERVERLAYOUT] Rebuild failed:", error);
                await message.author.send(
                    `<:WarningIcon:1514708751385497721> The rebuild stopped partway through: ${String(error.message || error).slice(0, 900)}. Some channels may already have been deleted or recreated. Check Fare's Manage Channels permission and the server channel list.`
                ).catch(() => {});
            }
        });

        collector.on("end", async collected => {
            if (!collected.size) {
                await dm.edit({ content: "Confirmation expired. No channels were changed.", embeds: [], components: [] }).catch(() => {});
            }
        });
    }
};
