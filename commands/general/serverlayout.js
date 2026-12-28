const {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
    PermissionFlagsBits
} = require("discord.js");
const { isBotOwner } = require("../../utils/entitlements");

const ROLE_DEFS = [
    ["Wavelet", 0x5865F2],
    ["Secret agent", 0x2B2D31],
    ["Rex Ki Test Bot", 0x5865F2],
    ["Zoya", 0xE5A4C8],
    ["Top.gg", 0xF47B20],
    ["NOIR", 0x171717],
    ["----BOT ROLES----", 0x777777],
    ["Giveaways", 0xF1C40F],
    ["Zoya Ping", 0xE5A4C8],
    ["Wavelet Ping", 0x5865F2],
    ["Announce", 0x3498DB],
    ["----SELF ROLES----", 0x777777],
    ["Server Bots", 0x5865F2],
    ["dev vc", 0x7289DA],
    ["Female", 0xEAA6C8],
    ["Male", 0x5DADE2],
    ["Member", 0xBFC5CC],
    ["Specials", 0x9B59B6],
    ["Guests", 0x95A5A6],
    ["Boosters", 0xF47FFF],
    ["Vips", 0xF1C40F],
    ["PARTNER BOT'S", 0x3498DB],
    ["CUSTOM BOT'S", 0x2ECC71],
    ["Core Team :/", 0x1ABC9C],
    ["Support Team :/", 0x3498DB],
    ["Admin :/", 0xE67E22],
    ["Co-Founder :/", 0xE74C3C],
    ["Founder :/", 0xC0392B],
    ["am.exe", 0x8E44AD],
    ["mod.exe", 0x3498DB],
    ["adm.exe", 0xE67E22],
    ["OFFICIAL APP'S", 0x2ECC71],
    ["Sv Wall", 0x5865F2],
    ["o_o", 0x95A5A6]
];

const P = PermissionFlagsBits;
const STAFF_PERMS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages, P.ManageThreads];
const ROLE_PERMS = {
    "Support Team :/": STAFF_PERMS,
    "Admin :/": [...STAFF_PERMS, P.ManageChannels, P.ManageRoles, P.KickMembers, P.BanMembers, P.ModerateMembers, P.ViewAuditLog],
    "Co-Founder :/": [...STAFF_PERMS, P.ManageChannels, P.ManageRoles, P.KickMembers, P.BanMembers, P.ModerateMembers, P.ViewAuditLog, P.ManageGuild, P.ManageWebhooks],
    "Founder :/": [],
    "o_o": [P.Administrator]
};

const LAYOUT = [
    { name: "ENTRANCE", channels: [
        ["〢welcome", "text"], ["〢rules", "text"], ["〢roles", "text"],
        ["〢annc", "announcement"], ["〢wishes", "text"]
    ]},
    { name: "FARE", channels: [
        ["〢fare﹒status", "text"], ["〢fare﹒update", "announcement"],
        ["〢fare﹒faq", "text"], ["〢fare﹒premium", "text"], ["〢fare﹒legal", "text"]
    ]},
    { name: "SUPPORT", channels: [
        ["〢support", "text"], ["〢bug﹒reports", "forum"],
        ["〢suggestions", "forum"], ["〢feedbacks", "forum"], ["〢tickets", "text"]
    ]},
    { name: "COMMUNITY", channels: [
        ["〢chat", "text"], ["〢media", "text"], ["〢commands", "text"], ["〢games", "text"]
    ]},
    { name: "VOICE CHANNELS", channels: [
        ["General", "voice"], ["Music 1", "voice"], ["Music 2", "voice"], ["Developers", "voice"]
    ]}
];

const isDivider = name => name.startsWith("----");
const roleOverwrites = (guild, roles, categoryName) => {
    const everyone = { id: guild.id, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [] };
    if (categoryName === "SUPPORT") {
        everyone.deny = [P.ViewChannel];
        const support = roles.get("Support Team :/");
        const admin = roles.get("Admin :/");
        const cofounder = roles.get("Co-Founder :/");
        for (const role of [support, admin, cofounder].filter(Boolean)) {
            // Staff access is granted through the category overwrite below.
        }
        return [everyone, ...[support, admin, cofounder].filter(Boolean).map(role => ({
            id: role.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.SendMessagesInThreads, P.CreatePublicThreads, P.ManageThreads]
        }))];
    }
    return [everyone];
};

module.exports = {
    name: "serverlayout",
    aliases: ["layoutreset", "cloneserverlayout", "servertemplate"],
    description: "Rebuilds this server using the Fare support-server layout.",
    async execute(message) {
        if (!message.guild) return message.reply("This command can only be used in a server.");
        if (!isBotOwner(message.author.id)) return message.reply("Only the bot owner can run this command.");

        const guild = message.guild;
        const me = guild.members.me || await guild.members.fetchMe();
        if (!me.permissions.has(P.ManageChannels) || !me.permissions.has(P.ManageRoles)) {
            return message.reply("Fare needs **Manage Channels** and **Manage Roles** permissions.");
        }

        const manageableRoles = guild.roles.cache.filter(role =>
            role.id !== guild.id && !role.managed && role.position < me.roles.highest.position
        );
        const protectedChannels = [
            guild.rulesChannelId ? guild.channels.cache.get(guild.rulesChannelId) : null,
            guild.publicUpdatesChannelId ? guild.channels.cache.get(guild.publicUpdatesChannelId) : null
        ].filter((channel, index, list) => channel && list.findIndex(item => item.id === channel.id) === index);

        const channelCount = guild.channels.cache.size;
        const roleCount = manageableRoles.size;
        const channelTotal = LAYOUT.reduce((n, category) => n + category.channels.length, 0);
        const embed = new EmbedBuilder().setColor(0x2B2D31).setTitle("Fare • Server rebuild")
            .setDescription(
                `This will rebuild **${guild.name}** into the Fare support-server layout.\n\n` +
                `• Delete up to **${channelCount - protectedChannels.length} existing channels/categories** (including ticket history).\n` +
                `• Delete **${roleCount} manageable custom roles** and create the screenshot roles in order. Managed integration/bot roles, @everyone and roles above Fare will be left untouched.\n` +
                `• Recreate **${LAYOUT.length} categories** and **${channelTotal} channels**, with colors and channel permissions.\n\n` +
                `Members will lose deleted role assignments. Existing channel permissions, tickets and message history will not be preserved. Community Rules/Updates channels, if Discord prevents deletion, will be reused.\n\n` +
                `**This cannot be automatically undone. Confirm only if you accept these changes.**`
            );

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`fare_layout_confirm:${guild.id}:${message.author.id}`).setLabel("Delete old channels & roles").setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId(`fare_layout_cancel:${guild.id}:${message.author.id}`).setLabel("Cancel").setStyle(ButtonStyle.Secondary)
        );
        let dm;
        try { dm = await message.author.send({ embeds: [embed], components: [row] }); }
        catch { return message.reply("I couldn't DM you. Enable DMs from server members and run the command again."); }
        await message.reply("Confirmation sent in DMs. Nothing has been changed yet.");

        const collector = dm.createMessageComponentCollector({ time: 60_000, max: 1 });
        collector.on("collect", async interaction => {
            if (interaction.user.id !== message.author.id) return interaction.reply({ content: "This confirmation belongs to the command requester.", ephemeral: true });
            if (interaction.customId.startsWith("fare_layout_cancel:")) {
                return interaction.update({ content: "Cancelled. No changes were made.", embeds: [], components: [] });
            }
            await interaction.update({ content: "Confirmed. Fare is rebuilding the server…", embeds: [], components: [] });

            try {
                const currentChannels = [...guild.channels.cache.values()].sort((a, b) =>
                    (a.type === ChannelType.GuildCategory ? 1 : 0) - (b.type === ChannelType.GuildCategory ? 1 : 0)
                );
                const protectedIds = new Set(protectedChannels.map(channel => channel.id));
                for (const channel of currentChannels) {
                    if (!protectedIds.has(channel.id)) await channel.delete("Owner-confirmed Fare support-server rebuild");
                }

                for (const role of manageableRoles.sort((a, b) => b.position - a.position).values()) {
                    await role.delete("Owner-confirmed Fare support-server role reset");
                }

                const roles = new Map();
                // Reverse creation so the visual hierarchy follows the supplied screenshot order.
                for (const [name, color] of [...ROLE_DEFS].reverse()) {
                    const role = await guild.roles.create({
                        name, color, hoist: !isDivider(name) && ["Founder :/", "Co-Founder :/", "Admin :/", "Support Team :/", "Core Team :/"].includes(name),
                        mentionable: ["Zoya Ping", "Wavelet Ping", "Announce", "Giveaways"].includes(name),
                        permissions: ROLE_PERMS[name] || [],
                        reason: "Create Fare support-server roles from the provided reference"
                    });
                    roles.set(name, role);
                }

                // Reposition created roles to match the screenshot's listed order.
                const orderedRoles = ROLE_DEFS.map(([name]) => roles.get(name)).filter(Boolean);
                await guild.roles.setPositions(orderedRoles.map((role, index) => ({ role: role.id, position: index + 1 })));

                // Give the command requester the top o_o role after the rebuild.
                const ownerMember = await guild.members.fetch(message.author.id);
                const ownerRole = roles.get("o_o");
                if (ownerRole) await ownerMember.roles.add(ownerRole, "Assign the Fare server owner their requested top Administrator role");

                let reusableIndex = 0;
                const created = [];
                for (const categoryData of LAYOUT) {
                    const overwrites = roleOverwrites(guild, roles, categoryData.name);
                    const category = await guild.channels.create({
                        name: categoryData.name, type: ChannelType.GuildCategory,
                        permissionOverwrites: overwrites,
                        reason: "Create Fare support-server category"
                    });
                    created.push(category);

                    for (const [name, kind] of categoryData.channels) {
                        let channel;
                        if (kind !== "voice" && reusableIndex < protectedChannels.length) {
                            channel = protectedChannels[reusableIndex++];
                            await channel.setName(name);
                            await channel.setParent(category.id, { lockPermissions: true });
                        } else {
                            channel = await guild.channels.create({
                                name,
                                type: kind === "voice" ? ChannelType.GuildVoice : kind === "announcement" ? ChannelType.GuildAnnouncement : kind === "forum" ? ChannelType.GuildForum : ChannelType.GuildText,
                                parent: category.id,
                                reason: "Create Fare support-server channel"
                            });
                        }
                        created.push(channel);
                    }
                }

                // Apply a few deliberate channel-level exceptions.
                const find = name => created.find(ch => ch.name === name);
                const entranceRules = find("〢rules");
                if (entranceRules) await entranceRules.permissionOverwrites.edit(guild.id, { SendMessages: false, AddReactions: false });
                const announce = find("〢annc");
                if (announce) await announce.permissionOverwrites.edit(guild.id, { SendMessages: false });
                const fareUpdates = find("〢fare﹒update");
                if (fareUpdates) await fareUpdates.permissionOverwrites.edit(guild.id, { SendMessages: false });
                const devVoice = find("Developers");
                if (devVoice) {
                    const devRole = roles.get("dev vc");
                    if (devRole) await devVoice.permissionOverwrites.edit(guild.id, { Connect: false });
                    if (devRole) await devVoice.permissionOverwrites.edit(devRole.id, { ViewChannel: true, Connect: true, Speak: true });
                }

                await message.author.send(
                    `✅ **Fare layout rebuilt** in **${guild.name}**. Created ${LAYOUT.length} categories, ${created.length - LAYOUT.length} channels and ${roles.size} roles. Old manageable custom roles and channels were removed; managed roles and protected Community channels were retained/reused. Check bot-specific permissions and reconnect any ticket system after the rebuild.`
                );
            } catch (error) {
                console.error("[SERVERLAYOUT] Rebuild failed:", error);
                await message.author.send(`⚠️ Rebuild stopped partway through: ${String(error.message || error).slice(0, 900)}. Some old items may already be deleted; inspect the server before rerunning.`).catch(() => {});
            }
        });
        collector.on("end", async collected => {
            if (!collected.size) await dm.edit({ content: "Confirmation expired. No changes were made.", embeds: [], components: [] }).catch(() => {});
        });
    }
};
