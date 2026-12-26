const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    PermissionFlagsBits
} = require("discord.js");
const { randomBytes } = require("node:crypto");

const COLOR = 0x2B2D31;
const PAGE_SIZE = 15;
const PAGE_TTL_MS = 5 * 60 * 1000;
const pagesById = new Map();

const PERMISSIONS = {
    administrator: { label: "Administrator", bit: PermissionFlagsBits.Administrator },
    manageguild: { label: "Manage Server", bit: PermissionFlagsBits.ManageGuild },
    managemessages: { label: "Manage Messages", bit: PermissionFlagsBits.ManageMessages },
    banmembers: { label: "Ban Members", bit: PermissionFlagsBits.BanMembers },
    kickmembers: { label: "Kick Members", bit: PermissionFlagsBits.KickMembers },
    moderatemembers: { label: "Moderate Members", bit: PermissionFlagsBits.ModerateMembers },
    managechannels: { label: "Manage Channels", bit: PermissionFlagsBits.ManageChannels },
    manageroles: { label: "Manage Roles", bit: PermissionFlagsBits.ManageRoles },
    viewauditlog: { label: "View Audit Log", bit: PermissionFlagsBits.ViewAuditLog }
};

function asNumber(value) {
    return Number(value || 0);
}

function memberLine(member, extra = "") {
    const tag = member.user.tag || member.user.username;
    return `• <@${member.id}> — **${tag}** · \`${member.id}\`${extra ? ` · ${extra}` : ""}`;
}

function roleLine(role) {
    return `• <@&${role.id}> — **${role.name}** · \`${role.id}\``;
}

function channelLine(channel) {
    const kind = channel.type === 4 ? "category"
        : channel.type === 2 ? "voice"
            : channel.type === 13 ? "stage"
                : channel.type === 15 ? "forum"
                    : channel.type === 5 ? "announcement"
                        : channel.type === 0 ? "text"
                            : channel.type === 11 ? "thread"
                                : "channel";
    return `• <#${channel.id}> — **${channel.name || "unnamed"}** · ${kind} · \`${channel.id}\``;
}

function emojiLine(emoji) {
    const display = emoji.toString();
    return `• ${display} — **:${emoji.name || "emoji"}:** · ${emoji.animated ? "animated" : "static"} · \`${emoji.id}\``;
}

function hasUserFlag(member, flagName) {
    try {
        return Boolean(member.user.flags?.has?.(flagName));
    } catch {
        return false;
    }
}

function hasAnyHypeSquadFlag(member) {
    try {
        const flags = member.user.flags?.toArray?.() || [];
        return flags.some((flag) => String(flag).toLowerCase().startsWith("hypesquad"));
    } catch {
        return false;
    }
}

function parseRoleFromPrefix(message, args) {
    const mentioned = message.mentions?.roles?.first?.();
    if (mentioned) return mentioned;
    const query = args.join(" ").trim();
    if (!query) return null;
    const id = query.match(/^(?:<@&)?(\d{17,20})>?$/)?.[1];
    if (id) return message.guild.roles.cache.get(id) || null;
    const normalized = query.replace(/^['"]|['"]$/g, "").toLowerCase();
    return message.guild.roles.cache.find((role) => role.name.toLowerCase() === normalized) || null;
}

function normalizePermission(value) {
    return String(value || "").toLowerCase().replace(/[\s_-]+/g, "");
}

async function fetchMembers(guild) {
    try {
        const members = await guild.members.fetch();
        return { members: [...members.values()], complete: true };
    } catch (error) {
        console.warn("LIST COMMAND MEMBER FETCH ERROR:", error?.message || String(error));
        return { members: [...guild.members.cache.values()], complete: false };
    }
}

function requesterHasPermission(context, permission) {
    return Boolean(
        context.member?.permissions?.has?.(permission) ||
        context.memberPermissions?.has?.(permission)
    );
}

function createPagePayload(title, lines, total, requesterId, notice = "") {
    const pages = [];
    for (let i = 0; i < lines.length; i += PAGE_SIZE) {
        pages.push(lines.slice(i, i + PAGE_SIZE));
    }
    if (!pages.length) pages.push(["No matching entries were found."]);

    let pageId = null;
    if (pages.length > 1) {
        pageId = randomBytes(5).toString("hex");
        const timeout = setTimeout(() => pagesById.delete(pageId), PAGE_TTL_MS);
        timeout.unref?.();
        pagesById.set(pageId, { title, pages, total, requesterId, notice, timeout });
    }

    return renderPage({ title, pages, total, requesterId, notice, pageIndex: 0, pageId });
}

function renderPage({ title, pages, total, requesterId, notice, pageIndex, pageId }) {
    const safeIndex = Math.max(0, Math.min(pageIndex, pages.length - 1));
    const pageLines = pages[safeIndex] || [];
    const description = [notice, ...pageLines].filter(Boolean).join("\n").slice(0, 4000) || "No matching entries were found.";
    const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle(title.slice(0, 256))
        .setDescription(description)
        .setFooter({ text: `${total} result${total === 1 ? "" : "s"} · Page ${safeIndex + 1}/${pages.length}` });

    const components = [];
    if (pageId && pages.length > 1) {
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId(`fare_list:${pageId}:prev`)
                .setLabel("Previous")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safeIndex === 0),
            new ButtonBuilder()
                .setCustomId(`fare_list:${pageId}:next`)
                .setLabel("Next")
                .setStyle(ButtonStyle.Secondary)
                .setDisabled(safeIndex >= pages.length - 1),
            new ButtonBuilder()
                .setCustomId(`fare_list:${pageId}:delete`)
                .setEmoji("<:delete:1533526007112400956>")
                .setStyle(ButtonStyle.Secondary)
        );
        components.push(row);
    }

    return { embeds: [embed], components, allowedMentions: { parse: [] } };
}

function handleListPagination(interaction) {
    const match = interaction.customId.match(/^fare_list:([a-f0-9]+):(prev|next|delete)$/);
    if (!match) return false;
    const [, pageId, direction] = match;
    const state = pagesById.get(pageId);
    if (!state) {
        void interaction.reply({ content: "This list has expired. Run the command again.", ephemeral: true });
        return true;
    }
    if (interaction.user.id !== state.requesterId) {
        void interaction.reply({ content: "Only the person who requested this list can change its page.", ephemeral: true });
        return true;
    }

    if (direction === "delete") {
        clearTimeout(state.timeout);
        pagesById.delete(pageId);
        void interaction.message.delete().catch(() => {
            void interaction.reply({ content: "I couldn't delete this list message. Check Fare's message permissions.", ephemeral: true }).catch(() => {});
        });
        return true;
    }

    const pageIndex = Math.max(0, Math.min(
        state.pages.length - 1,
        (interaction.message.embeds[0]?.footer?.text.match(/Page (\d+)\//)?.[1]
            ? Number(interaction.message.embeds[0].footer.text.match(/Page (\d+)\//)[1]) - 1
            : 0) + (direction === "next" ? 1 : -1)
    ));
    void interaction.update({
        ...renderPage({ ...state, pageIndex, pageId }),
        allowedMentions: { parse: [] }
    });
    return true;
}

async function executeListCommand(context, subcommand, { role = null, permission = null, prefixMessage = null, prefixArgs = [] } = {}) {
    const { guild, user, reply } = context;
    if (!guild) {
        return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("List commands can only be used in a server.")] });
    }

    const aliases = {
        activedev: "activedeveloper",
        bugs: "bughunters",
        timeout: "timeouts",
        in: "inrole"
    };
    const type = aliases[String(subcommand || "").toLowerCase()] || String(subcommand || "").toLowerCase();
    const validTypes = new Set([
        "bots", "admins", "mods", "roles", "inrole", "early", "createdat", "bans", "invoice",
        "activedeveloper", "bughunters", "hypesquad", "pending", "channels", "users", "timeouts",
        "joinedat", "hasperms", "boosters", "emojis"
    ]);

    if (!validTypes.has(type)) {
        const help = new EmbedBuilder()
            .setColor(COLOR)
            .setTitle("List Commands")
            .setDescription([
                "Use `,list <type>` or `/list <type>`.",
                "Available: `bots`, `admins`, `mods`, `roles`, `inrole`, `early`, `createdat`, `bans`, `invoice`, `activedeveloper`, `bughunters`, `hypesquad`, `pending`, `channels`, `users`, `timeouts`, `joinedat`, `hasperms`, `boosters`, `emojis`.",
                "`inrole` needs a role; `hasperms` needs a permission name."
            ].join("\n"));
        return reply({ embeds: [help], allowedMentions: { parse: [] } });
    }

    if (type === "invoice") {
        return reply({
            embeds: [new EmbedBuilder()
                .setColor(COLOR)
                .setTitle("Invoice List")
                .setDescription("Fare has no payment or invoice records connected, so there are no invoices available to list.")]
        });
    }

    if (type === "inrole") {
        role = role || (prefixMessage ? parseRoleFromPrefix(prefixMessage, prefixArgs) : null);
        if (!role) {
            return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("Choose a role. Use `,list inrole @role` or select a role in `/list inrole`.")] });
        }
    }

    if (type === "hasperms") {
        const requested = normalizePermission(permission || prefixArgs.join(" "));
        if (!requested || !PERMISSIONS[requested]) {
            const choices = Object.values(PERMISSIONS).map((entry) => `\`${entry.label}\``).join(", ");
            return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription(`Choose one permission: ${choices}.`)] });
        }
        permission = PERMISSIONS[requested];
    }
    if (type === "channels" && !context.member) {
        return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("I couldn't resolve your server permissions, so I can't safely list visible channels.")] });
    }

    if (type === "bans" && !requesterHasPermission(context, PermissionFlagsBits.BanMembers)) {
        return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("You need **Ban Members** permission to view the ban list.")] });
    }
    if (type === "timeouts" && ![
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.ManageGuild,
        PermissionFlagsBits.Administrator
    ].some((permissionBit) => requesterHasPermission(context, permissionBit))) {
        return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("You need **Moderate Members** or **Manage Server** permission to view active timeouts.")] });
    }
    if (type === "pending" && !requesterHasPermission(context, PermissionFlagsBits.ManageGuild)) {
        return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("You need **Manage Server** permission to view members awaiting screening.")] });
    }

    let rows = [];
    let notice = "";
    const title = `⋆ ${type === "inrole" ? `members in ${role.name}` : type === "hasperms" ? `members with ${permission.label}` : type === "channels" ? "channels visible to you" : type}`;

    if (type === "roles") {
        rows = [...guild.roles.cache.values()]
            .filter((item) => item.id !== guild.id)
            .sort((a, b) => b.position - a.position)
            .map(roleLine);
    } else if (type === "channels") {
        rows = [...guild.channels.cache.values()]
            .filter((channel) => context.member && channel && channel.id && typeof channel.name === "string" &&
                channel.permissionsFor(context.member)?.has(PermissionFlagsBits.ViewChannel))
            .sort((a, b) => (a.rawPosition || 0) - (b.rawPosition || 0))
            .map(channelLine);
    } else if (type === "emojis") {
        rows = [...guild.emojis.cache.values()].sort((a, b) => (a.name || "").localeCompare(b.name || "")).map(emojiLine);
    } else if (type === "bans") {
        try {
            const bans = await guild.bans.fetch();
            rows = [...bans.values()]
                .sort((a, b) => (a.user.tag || a.user.username).localeCompare(b.user.tag || b.user.username))
                .map((ban) => `• **${ban.user.tag || ban.user.username}** · \`${ban.user.id}\`${ban.reason ? ` · ${ban.reason.slice(0, 120)}` : ""}`);
        } catch (error) {
            console.warn("LIST BANS FETCH ERROR:", error?.message || String(error));
            return reply({ embeds: [new EmbedBuilder().setColor(COLOR).setDescription("I couldn't fetch this server's bans. Make sure Fare has **Ban Members** permission.")] });
        }
    } else {
        const { members, complete } = await fetchMembers(guild);
        if (!complete) notice = "Showing cached members only; I couldn't fetch the full member list.\n\n";
        if (["early", "activedeveloper", "bughunters", "hypesquad"].includes(type)) {
            notice += "Discord only exposes public account-badge flags to Fare.\n\n";
        }

        const moderators = [
            PermissionFlagsBits.ManageGuild,
            PermissionFlagsBits.ManageMessages,
            PermissionFlagsBits.BanMembers,
            PermissionFlagsBits.KickMembers,
            PermissionFlagsBits.ModerateMembers
        ];
        let selected = members;

        switch (type) {
            case "bots": selected = members.filter((m) => m.user.bot); break;
            case "users": selected = members.filter((m) => !m.user.bot); break;
            case "admins": selected = members.filter((m) => m.permissions.has(PermissionFlagsBits.Administrator)); break;
            case "mods": selected = members.filter((m) => moderators.some((p) => m.permissions.has(p))); break;
            case "inrole": selected = members.filter((m) => m.roles.cache.has(role.id)); break;
            case "early": selected = members.filter((m) => hasUserFlag(m, "PremiumEarlySupporter")); break;
            case "activedeveloper": selected = members.filter((m) => hasUserFlag(m, "ActiveDeveloper")); break;
            case "bughunters": selected = members.filter((m) => hasUserFlag(m, "BugHunterLevel1") || hasUserFlag(m, "BugHunterLevel2")); break;
            case "hypesquad": selected = members.filter(hasAnyHypeSquadFlag); break;
            case "pending": selected = members.filter((m) => Boolean(m.pending)); break;
            case "timeouts": selected = members.filter((m) => asNumber(m.communicationDisabledUntilTimestamp) > Date.now()); break;
            case "boosters": selected = members.filter((m) => Boolean(m.premiumSince)); break;
            case "hasperms": selected = members.filter((m) => m.permissions.has(permission.bit)); break;
            case "createdat":
                selected = [...members].sort((a, b) => asNumber(b.user.createdTimestamp) - asNumber(a.user.createdTimestamp));
                break;
            case "joinedat":
                selected = [...members].sort((a, b) => asNumber(b.joinedTimestamp) - asNumber(a.joinedTimestamp));
                break;
        }

        if (type === "createdat") {
            rows = selected.map((m) => memberLine(m, `created <t:${Math.floor(asNumber(m.user.createdTimestamp) / 1000)}:R>`));
        } else if (type === "joinedat") {
            rows = selected.map((m) => memberLine(m, m.joinedTimestamp ? `joined <t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : "join date unavailable"));
        } else if (type === "timeouts") {
            rows = selected.map((m) => memberLine(m, `until <t:${Math.floor(asNumber(m.communicationDisabledUntilTimestamp) / 1000)}:R>`));
        } else {
            rows = selected.map((m) => memberLine(m));
        }
    }

    if (!rows.length) rows = ["No matching entries were found."];
    return reply(createPagePayload(title, rows, rows[0] === "No matching entries were found." ? 0 : rows.length, user.id, notice));
}

module.exports = {
    executeListCommand,
    handleListPagination,
    PERMISSIONS
};
