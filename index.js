process.on("unhandledRejection", (err) => {
    console.error("========== UNHANDLED REJECTION ==========");
    console.error(err);
    console.error(err?.stack);
});

process.on("uncaughtException", (err) => {
    console.error("========== UNCAUGHT EXCEPTION ==========");
    console.error(err);
    console.error(err?.stack);
});

console.log("Node Version:", process.version);

const {
    Client,
    GatewayIntentBits,
    DefaultWebSocketManagerOptions,
    Collection,
    Partials,
    EmbedBuilder,
    ContainerBuilder,
    TextDisplayBuilder,
    SectionBuilder,
    ThumbnailBuilder,
    MessageFlags
} = require("discord.js");

const http = require("http");

const fs = require("fs");
const path = require("path");

const db = require("./database");
const { hasNoPrefix, hasServerPremium, isBotOwner } = require("./utils/entitlements");
const { forwardDmReply } = require("./utils/dmReplyRelay");

function createAfkNotice(message, content, color = 0xD3D3D3, user = message.author) {
    const avatar = user.displayAvatarURL({ extension: "png", size: 128 });
    const container = new ContainerBuilder()
        .setAccentColor(color)
        .addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(content))
                .setThumbnailAccessory(new ThumbnailBuilder().setURL(avatar))
        );

    return {
        components: [container],
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { parse: [], repliedUser: false }
    };
}

function createAfkEmbed(user, authorText, description) {
    return {
        embeds: [new EmbedBuilder()
            .setColor(0x2B2D31)
            .setAuthor({ name: authorText, iconURL: user.displayAvatarURL({ extension: "png", size: 128 }) })
            .setDescription(description)],
        allowedMentions: { parse: [], repliedUser: false }
    };
}

setInterval(() => {
    const mem = process.memoryUsage();

    console.log(
        "RAM:",
        Math.round(mem.rss / 1024 / 1024) + "MB"
    );
}, 60000);

DefaultWebSocketManagerOptions.identifyProperties.os = "Android";
DefaultWebSocketManagerOptions.identifyProperties.browser = "Discord VR";
DefaultWebSocketManagerOptions.identifyProperties.device = "Discord VR";

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.DirectMessages
    ],
    partials: [Partials.Channel],

    allowedMentions: {
        repliedUser: false
    }
});

// ======================
// WEBSITE STATS + LIVE HEALTH API
// ======================
const loadedEventModules = new Set();
const websiteLookupRate = new Map();
let cpuBaseline = process.cpuUsage();
let cpuBaselineAt = Date.now();

// ======================
// WEBSITE STATS API
// ======================

http.createServer(async (req, res) => {

    const url = new URL(
        req.url,
        `http://${req.headers.host}`
    );

    // ----------------------
    // SERVER LIST
    // ----------------------

    if (url.pathname === "/api/servers") {

        const servers = client.guilds.cache.map(guild => ({
            id: guild.id,
            name: guild.name,
            icon: guild.iconURL({
                extension: "png",
                size: 128
            }),
            banner: guild.bannerURL({
                extension: "png",
                size: 512
            }),
            members: guild.memberCount || 0
        }));

        res.writeHead(200, {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store"
        });

        return res.end(JSON.stringify({
            success: true,
            count: servers.length,
            servers
        }));
    }

    // ----------------------
    // PUBLIC USER LOOKUP
    // ----------------------

    if (url.pathname === "/api/user") {
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Cache-Control", "no-store");

        if (req.method !== "GET") {
            res.writeHead(405, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({
                success: false,
                error: "Method not allowed"
            }));
        }

        const ip = String(
            req.headers["x-forwarded-for"] ||
            req.socket.remoteAddress ||
            "unknown"
        ).split(",")[0].trim();

        const now = Date.now();
        const recent = websiteLookupRate.get(ip);

        if (!recent || now - recent.startedAt > 60000) {
            websiteLookupRate.set(ip, { startedAt: now, count: 1 });
        } else if (recent.count >= 20) {
            res.writeHead(429, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({
                success: false,
                error: "Too many lookups. Please try again in a minute."
            }));
        } else {
            recent.count++;
        }

        const query = String(url.searchParams.get("q") || "").trim();

        if (!query || query.length > 64) {
            res.writeHead(400, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({
                success: false,
                error: "Enter a Discord user ID or a username known to Fare."
            }));
        }

        let user = null;

        if (/^\d{17,20}$/.test(query)) {
            try {
                user = await client.users.fetch(query);
            } catch {
                user = null;
            }
        } else {
            const username = query.replace(/^@/, "").toLowerCase();
            user = client.users.cache.find(candidate =>
                candidate.username.toLowerCase() === username ||
                String(candidate.globalName || "").toLowerCase() === username
            ) || null;
        }

        if (!user) {
            res.writeHead(404, { "Content-Type": "application/json" });
            return res.end(JSON.stringify({
                success: false,
                error: "User not found. Try their Discord ID instead."
            }));
        }

        const mutualServers = await Promise.all(
            [...client.guilds.cache.values()].map(async guild => {
                try {
                    const member = guild.members.cache.get(user.id)
                        || await guild.members.fetch({ user: user.id, force: false });
                    if (!member) return null;
                    return {
                        id: guild.id,
                        name: guild.name,
                        icon: guild.iconURL({ extension: "png", size: 128 }),
                        members: guild.memberCount || 0
                    };
                } catch {
                    return null;
                }
            })
        );

        const createdAt = user.createdAt instanceof Date
            ? user.createdAt.toISOString()
            : null;

        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                displayName: user.globalName || user.username,
                avatar: user.displayAvatarURL({ extension: "png", size: 256 }),
                banner: user.bannerURL({ extension: "png", size: 512 }),
                createdAt,
                bot: Boolean(user.bot),
                mutualServers: mutualServers.filter(Boolean)
            }
        }));
    }

    // ----------------------
    // WEBSITE STATS
    // ----------------------

    if (url.pathname === "/stats") {

        res.writeHead(200, {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-store"
        });

        return res.end(JSON.stringify({
            servers: client.guilds.cache.size,

            users: client.guilds.cache.reduce(
                (total, guild) =>
                    total + (guild.memberCount || 0),
                0
            ),

            commands: client.commands.size,

            ping: client.ws.ping,
            uptime: process.uptime()
        }));
    }

    // ----------------------
    // LIVE SERVICE HEALTH
    // ----------------------
    if (url.pathname === "/health") {
        (async () => {
            const now = Date.now();
            const elapsedMs = Math.max(1, now - cpuBaselineAt);
            const cpu = process.cpuUsage(cpuBaseline);
            cpuBaseline = process.cpuUsage();
            cpuBaselineAt = now;
            let database = "unavailable";
            try {
                await db.get("__fare_status_probe__");
                database = "operational";
            } catch (error) {
                console.error("[HEALTH] Database probe failed:", error.message);
            }
            const ready = client.isReady();
            const shards = [...client.ws.shards.values()].map(shard => ({
                id: shard.id,
                status: shard.status,
                ping: Number.isFinite(shard.ping) ? shard.ping : null
            }));
            const memory = process.memoryUsage();
            const antinukeLoaded = loadedEventModules.has("antinuke.js");
            const data = {
                checkedAt: new Date(now).toISOString(),
                bot: {
                    ready,
                    uptimeSeconds: process.uptime(),
                    cpuPercent: Math.round(((cpu.user + cpu.system) / 1000 / elapsedMs) * 10000) / 100,
                    memory: {
                        rssBytes: memory.rss,
                        heapUsedBytes: memory.heapUsed,
                        heapTotalBytes: memory.heapTotal
                    },
                    servers: client.guilds.cache.size,
                    users: client.guilds.cache.reduce((n, guild) => n + (guild.memberCount || 0), 0),
                    commands: client.commands.size
                },
                gateway: {
                    connected: ready && client.ws.status === 0,
                    pingMs: Number.isFinite(client.ws.ping) && client.ws.ping >= 0 ? client.ws.ping : null,
                    shards
                },
                api: { operational: true },
                database: { operational: database === "operational" },
                protection: {
                    antinukeModuleLoaded: antinukeLoaded
                }
            };
            const overall = data.bot.ready && data.gateway.connected && data.database.operational;
            res.writeHead(overall ? 200 : 503, {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*",
                "Cache-Control": "no-store"
            });
            res.end(JSON.stringify({ success: true, overall, ...data }));
        })().catch(error => {
            console.error("[HEALTH] Endpoint failed:", error);
            if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
            res.end(JSON.stringify({ success: false, error: "Health check failed" }));
        });
        return;
    }

    // ----------------------
    // RAILWAY HEALTH CHECK
    // ----------------------

    if (url.pathname === "/") {

        res.writeHead(200, {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
        });

        return res.end(JSON.stringify({
            success: true,
            bot: "Fare",
            status: "online"
        }));
    }

    // ----------------------
    // NOT FOUND
    // ----------------------

    res.writeHead(404, {
        "Content-Type": "application/json"
    });

    return res.end(JSON.stringify({
        success: false,
        error: "Not found"
    }));

}).listen(process.env.PORT || 3000);

client.commands = new Collection();
client.queues = new Map();
const cooldowns = new Collection();
const pendingCustomizeResetAll = new Map();

// =========================
// SLASH COMMAND LOADER
// =========================

client.slashCommands = new Collection();

const slashPath = path.join(__dirname, "commands", "slash");

if (fs.existsSync(slashPath)) {
    const slashFiles = fs.readdirSync(slashPath)
        .filter(file => file.endsWith(".js"));

    for (const file of slashFiles) {
        const command = require(path.join(slashPath, file));

        client.slashCommands.set(command.data.name, command);
    }
}

// =========================
// SLASH COMMAND HANDLER
// =========================

client.on("interactionCreate", async interaction => {
    try {
        const entitlementManager = require("./utils/entitlementManager");
        if (interaction.isButton() || interaction.isModalSubmit()) {
            await entitlementManager.handleInteraction(interaction);
            if ((interaction.isButton() && interaction.customId.startsWith("fare_ent_open:")) ||
                (interaction.isModalSubmit() && interaction.customId.startsWith("fare_ent_redeem:"))) return;
        }
    } catch (error) {
        console.error("[ENTITLEMENT INTERACTION]", error);
        const payload = { content: "Something went wrong while handling that redemption.", ephemeral: true };
        if (interaction.deferred || interaction.replied) await interaction.followUp(payload).catch(() => {});
        else await interaction.reply(payload).catch(() => {});
        return;
    }

    if (interaction.isButton() && interaction.customId.startsWith("fare_ticket:")) {
        try {
            const ticketCommand = require("./commands/ticket/ticket");
            await ticketCommand.handleInteraction(interaction);
        } catch (error) {
            console.error("TICKET INTERACTION ERROR:", error);
            const reply = { content: "Something went wrong while handling this ticket action.", ephemeral: true };
            if (interaction.deferred || interaction.replied) await interaction.followUp(reply).catch(() => {});
            else await interaction.reply(reply).catch(() => {});
        }
        return;
    }

    if (!interaction.isChatInputCommand()) return;
    const command = client.slashCommands.get(interaction.commandName);
    if (!command) return;
    try {
        await command.execute(interaction, client);
    } catch (error) {
        console.error("SLASH COMMAND ERROR:", error);
        const reply = { content: "❌ Something went wrong while executing this command.", ephemeral: true };
        if (interaction.deferred || interaction.replied) await interaction.editReply(reply).catch(() => {});
        else await interaction.reply(reply).catch(() => {});
    }
});

// =========================
// EVENT LOADER
// =========================

const eventPath = path.join(__dirname, "events");

const eventFiles = fs
    .readdirSync(eventPath)
    .filter(file => file.endsWith(".js"));

for (const file of eventFiles) {
    if (file === "musicPanel.js") continue;

    const filePath = path.join(eventPath, file);
    const event = require(filePath);

    if (typeof event === "function") {
        event(client);
        loadedEventModules.add(file);
    }
}

const DEFAULT_PREFIX = ",";

// =========================
// COMMAND LOADER
// =========================

const foldersPath = path.join(__dirname, "commands");

// Recursively load commands, including nested security modules.
function loadCommands(directory) {
    const entries = fs.readdirSync(directory, { withFileTypes: true });

    for (const entry of entries) {
        const entryPath = path.join(directory, entry.name);

        if (entry.isDirectory()) {
            loadCommands(entryPath);
            continue;
        }

        if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
        if (path.relative(foldersPath, entryPath).split(path.sep)[0] === "slash") continue;

        try {
            const command = require(entryPath);
            if (!command?.name || typeof command.execute !== "function") continue;
            command.category = path.relative(foldersPath, entryPath).split(path.sep)[0];

            client.commands.set(command.name.toLowerCase(), command);
            if (Array.isArray(command.aliases)) {
                for (const alias of command.aliases) {
                    if (typeof alias === "string" && alias.length) {
                        client.commands.set(alias.toLowerCase(), command);
                    }
                }
            }
            console.log(`[COMMAND] Loaded ${command.name} from ${path.relative(__dirname, entryPath)}`);
        } catch (error) {
            console.error(`[COMMAND] Failed to load ${entryPath}:`, error);
        }
    }
}

loadCommands(foldersPath);

// =========================
// BOT READY
// =========================

client.once("clientReady", () => {
    console.log(`🤖 Fare Bot logged in as ${client.user.tag}`);

    require("./events/giveawayManager")(client);
    require("./utils/entitlementManager").startExpiryWatcher(client);


// =========================
// FARE PRESENCE ROTATION (10 SECOND INTERVAL)
// =========================

let statusIndex = 0;

const updateStatus = () => {
    const users = client.guilds.cache.reduce(
        (total, guild) => total + (guild.memberCount || 0),
        0
    );
    const servers = client.guilds.cache.size;
    const activities = [
        {
            name: "/help for cmds",
            type: 1
        },
        {
            name: `${users.toLocaleString("en-US")} Users · ${servers.toLocaleString("en-US")} Servers`,
            type: 3
        },
    ];
    const activity = activities[statusIndex];
    statusIndex = (statusIndex + 1) % activities.length;

    client.user.setPresence({
        status: "online",
        activities: [activity]
    });

    console.log("🔄 Presence updated.");
};

updateStatus();
setInterval(updateStatus, 10 * 1000);
    // =========================
    // MESSAGE CREATE
    // =========================

    client.on("messageCreate", async (message) => {
        if (message.author.bot) return;
        if (!message.guild) {
            try {
                if (await require("./utils/entitlementManager").ownerDm(message)) return;
            } catch (error) {
                console.error("[ENTITLEMENT OWNER DM]", error);
                return message.reply("The entitlement command failed. Check the bot logs.").catch(() => {});
            }
        }


        // Owner-only global server-profile reset, available only in DMs.
        const resetAllMatch = message.content.trim().match(/^customize\s+resetall(?:\s+(confirm|cancel))?$/i);
        if (resetAllMatch) {
            if (!isBotOwner(message.author.id)) {
                return message.reply("Only the configured Fare bot owner can use this command.");
            }
            if (message.guild) {
                return message.reply("DM Fare with `customize resetall` to use this command.");
            }

            const action = (resetAllMatch[1] || "").toLowerCase();
            const pending = pendingCustomizeResetAll.get(message.author.id);
            if (action === "cancel") {
                pendingCustomizeResetAll.delete(message.author.id);
                return message.reply("Global reset cancelled.");
            }
            if (action !== "confirm") {
                pendingCustomizeResetAll.set(message.author.id, Date.now() + 60_000);
                return message.reply("This will reset Fare’s **server avatar, banner, nickname, bio and nameplate** in every server it is currently in.\n\nTo confirm within 60 seconds, send `customize resetall confirm`. To cancel, send `customize resetall cancel`.");
            }
            if (!pending || pending < Date.now()) {
                pendingCustomizeResetAll.delete(message.author.id);
                return message.reply("No active reset confirmation. Send `customize resetall` first.");
            }

            pendingCustomizeResetAll.delete(message.author.id);
            await message.reply("Starting the global server-profile reset…");
            const resetBody = {
                bio: null,
                avatar: null,
                banner: null,
                nick: null,
                display_name_font_id: null,
                display_name_effect_id: null,
                display_name_colors: null
            };
            let succeeded = 0;
            const failedGuilds = [];
            const guilds = [...client.guilds.cache.values()];
            for (const guild of guilds) {
                try {
                    await client.rest.patch(`/guilds/${guild.id}/members/@me`, { body: resetBody });
                    succeeded++;
                } catch (error) {
                    failedGuilds.push(guild.name || guild.id);
                    console.error(`GLOBAL SERVER PROFILE RESET FAILED (${guild.name} | ${guild.id}):`, error?.rawError || error);
                }
            }

            const failedSummary = failedGuilds.length
                ? `\\n\\n**Failed servers ( ${failedGuilds.length} ):**\\n${failedGuilds.map(name => `• ${name}`).join("\\n")}`
                : "";
            const resultMessage = `Global reset finished. Reset: **${succeeded}** server(s). Failed: **${failedGuilds.length}** server(s).${failedSummary}`;
            if (resultMessage.length <= 1900) {
                return message.reply(resultMessage);
            }

            await message.reply(`Global reset finished. Reset: **${succeeded}** server(s). Failed: **${failedGuilds.length}** server(s). The failed server list follows:`);
            let chunk = "";
            for (const name of failedGuilds) {
                const line = `• ${name}\\n`;
                if (chunk.length + line.length > 1800) {
                    await message.channel.send(chunk);
                    chunk = "";
                }
                chunk += line;
            }
            if (chunk) return message.channel.send(chunk);
        }

        if (!message.guild && await forwardDmReply(client, message)) return;

        // =========================
        // REMOVE GLOBAL AFK
        // =========================

        const globalAfk = await db.get(
            `afk_${message.author.id}`
        );

        if (globalAfk) {
            await db.delete(
                `afk_${message.author.id}`
            );

            const mentionCount = globalAfk.mentions || 0;
            const mentionLinks = Array.isArray(globalAfk.mentionLinks) ? globalAfk.mentionLinks : [];
            const mentionDetails = mentionCount > 0
                ? `\n\nYou were mentioned **${mentionCount}** time${mentionCount === 1 ? "" : "s"} while AFK.` +
                  (mentionLinks.length ? `\n\n${mentionLinks.map((url, index) => `[${index + 1}. Jump to message](${url})`).join("\n")}` : "")
                : "";
            message.reply(createAfkEmbed(
                message.author,
                `${message.author.username}, Welcome Back!`,
                `You went Global AFK <t:${Math.floor(globalAfk.since / 1000)}:R> with the reason [**${globalAfk.reason}**](https://discord.gg/rgvaneUnDe).${mentionDetails}`
            ));
        }

        // =========================
        // REMOVE SERVER AFK
        // =========================

        if (message.guild) {
            const serverAfk = await db.get(
                `afk_${message.guild.id}_${message.author.id}`
            );

            if (serverAfk) {
                await db.delete(
                    `afk_${message.guild.id}_${message.author.id}`
                );

                const mentionCount = serverAfk.mentions || 0;
                const mentionLinks = Array.isArray(serverAfk.mentionLinks) ? serverAfk.mentionLinks : [];
                const mentionDetails = mentionCount > 0
                    ? `\n\nYou were mentioned **${mentionCount}** time${mentionCount === 1 ? "" : "s"} while AFK.` +
                      (mentionLinks.length ? `\n\n${mentionLinks.map((url, index) => `[${index + 1}. Jump to message](${url})`).join("\n")}` : "")
                    : "";
                message.reply(createAfkEmbed(
                    message.author,
                    `${message.author.username}, Welcome Back!`,
                    `You went Server AFK <t:${Math.floor(serverAfk.since / 1000)}:R> with the reason [**${serverAfk.reason}**](https://discord.gg/rgvaneUnDe).${mentionDetails}`
                ));
            }
        }

        // =========================
        // AFK MENTION SYSTEM
        // =========================

        if (message.guild) {
            for (const user of message.mentions.users.values()) {
                const globalKey = `afk_${user.id}`;
                const serverKey = `afk_${message.guild.id}_${user.id}`;

                let data = await db.get(globalKey);
                let key = globalKey;

                if (!data) {
                    data = await db.get(serverKey);
                    key = serverKey;
                }

                if (!data) continue;

                data.mentions = (data.mentions || 0) + 1;
                data.mentionLinks = Array.isArray(data.mentionLinks) ? data.mentionLinks : [];
                data.mentionLinks.push(message.url);
                data.mentionLinks = data.mentionLinks.slice(-5);
                await db.set(key, data);
                message.reply(createAfkEmbed(
                    user,
                    `${user.username} is currently AFK!`,
                    `Reason: [**${data.reason}**](https://discord.gg/rgvaneUnDe)\nSince: <t:${Math.floor(data.since / 1000)}:R>`
                ));
            }
        }

        // =========================
        // IGNORE BOT MESSAGES
        // =========================

        if (message.author.bot) return;

        // =========================
        // STATS
        // =========================

        await db.add(
            `stats.${message.author.id}.messages`,
            1
        );

        await db.add(
            `stats.${message.author.id}.xp`,
            5
        );

        // =========================
        // AI REPLY SYSTEM
        // =========================

        if (message.reference) {
            try {
                const replied = await message.channel.messages.fetch(
                    message.reference.messageId
                );

                const isAiMessage =
                    replied.reactions.cache.some(
                        r => r.emoji.id === "1514699727072133233"
                    );

                if (isAiMessage) {
                    const aiCommand = client.commands.get("ai");

                    if (aiCommand) {
                        return aiCommand.execute(
                            message,
                            message.content.split(" ")
                        );
                    }
                }
            } catch (err) {
                console.log(
                    "AI CHECK ERROR:",
                    err?.message || String(err)
                );
            }
        }

        if (message.author.bot) return;

        // =========================
        // CHAT STORAGE
        // =========================

        await db.push(
            `chat_${message.author.id}`,
            message.content
        );

        // =========================
        // GLOBAL AFK CHECK
        // =========================

        const afkData = await db.get(
            `afk_${message.author.id}`
        );

        if (afkData) {
            await db.delete(
                `afk_${message.author.id}`
            );

            message
                .reply(createAfkNotice(
                    message,
                    `<:Tick:1514714190500335677> Welcome back ${message.author}`
                ))
                .then(m => {
                    setTimeout(() => {
                        m.delete().catch(() => {});
                    }, 5000);
                });
        }

        // =========================
        // BOT MENTION / PREFIX INFO
        // =========================

        if (
            message.content === `<@${client.user.id}>` ||
            message.content === `<@!${client.user.id}>`
        ) {
            const embed = new EmbedBuilder()
                .setColor("#D3D3D3")
                .setTitle("<:bot1:1514699532686852227> | Prefix Info")
                .setDescription(
                    `<:dot:1514706694079254730> Prefix Help
Hey ${message.author}! Here are my current prefixes:

<:dot:1514706694079254730> Details

> <:arrow:1514699753462566953> Global Prefix : \`,\`
> <:arrow:1514699753462566953> Server Prefix : \`,\`

> Tip: Use \`,help\` to see all my commands.`
                );

            const pingMsg = await message.reply({
                embeds: [embed]
            });

            setTimeout(() => {
                pingMsg.delete().catch(() => {});
            }, 15000);

            return;
        }

        // =========================
        // NO PREFIX
        // =========================

        const isNoPrefix = await hasNoPrefix(message.author.id);

        let args;
        let commandName;

        const savedPrefixes = message.guild
    ? await db.get(`server_prefixes_${message.guild.id}`)
    : [];

const customPrefixes = Array.isArray(savedPrefixes)
    ? savedPrefixes.filter(prefix => typeof prefix === 'string' && prefix.length > 0)
    : [];

const activePrefixes = customPrefixes.length
    ? customPrefixes
    : [DEFAULT_PREFIX];

const prefixesToCheck = [...activePrefixes]
    .sort((a, b) => b.length - a.length);

const matchedPrefix = prefixesToCheck.find(prefix =>
    message.content.startsWith(prefix)
);

if (matchedPrefix) {
    args = message.content
        .slice(matchedPrefix.length)
        .trim()
        .split(/ +/);

    commandName = (args.shift() || '').toLowerCase();
} else if (isNoPrefix) {
    args = message.content
        .trim()
        .split(/ +/);

    commandName = (args.shift() || '').toLowerCase();
} else {
    return;
    }

        // =========================
        // FIND COMMAND
        // =========================

        const command = client.commands.get(commandName);

        if (!command) return;

        if (command.category === "music" && message.guild && !(await hasServerPremium(message.guild.id))) {
            return message.reply("The Premium Music System is exclusive to **Server Premium** servers. Ask your server owner to activate Server Premium.");
        }

        // =========================
        // COOLDOWN
        // =========================

        const isCustomizeMenu =
            command.name === "customize" &&
            (!args[0] || args[0].toLowerCase() === "help");
        const cooldown = isCustomizeMenu ? 10000 : 5000;
        const cooldownKey = command.name === "customize"
            ? (isCustomizeMenu ? "customize:menu" : "customize:action")
            : command.name;

        if (!cooldowns.has(cooldownKey)) {
            cooldowns.set(
                cooldownKey,
                new Collection()
            );
        }

        const now = Date.now();
        const timestamps = cooldowns.get(cooldownKey);

        if (timestamps.has(message.author.id)) {
            const expirationTime =
                timestamps.get(message.author.id) + cooldown;

            if (now < expirationTime) {
                const timeLeft =
                    ((expirationTime - now) / 1000).toFixed(2);

                const cooldownEmbed = new EmbedBuilder()
                    .setColor("#FF7F7F")
                    .setTitle("You can't use this command!")
                    .setDescription(
                        `<a:spider_cross:1514728338701287640> You are under cooldown to this command!

<:arrow:1514699753462566953> Cooldown ~ \`${timeLeft} s\``
                    );

                const msg = await message.reply({
                    embeds: [cooldownEmbed]
                });

                setTimeout(() => {
                    msg.delete().catch(() => {});
                }, 10000);

                return;
            }
        }

        timestamps.set(
            message.author.id,
            now
        );

        setTimeout(() => {
            timestamps.delete(message.author.id);
        }, cooldown);

        // =========================
        // EXECUTE COMMAND
        // =========================

        try {
            await command.execute(
                message,
                args,
                client
            );

        } catch (err) {
            console.error(
                "COMMAND ERROR:",
                err?.message || String(err)
            );

            message.reply(
                "<:WarningIcon:1514708751385497721> **__Error running command!__**"
            );
        }
    });
});


// =========================
// REGISTER SLASH COMMANDS
// =========================

client.once("clientReady", async () => {
    try {
        const guildId = process.env.GUILD_ID;

        const existing = await client.application.commands.fetch(
            guildId ? { guildId } : {}
        );

        const localCommandNames = new Set(client.slashCommands.map(command => command.data.name));
        const commands = [
            ...existing
                .filter(command => !localCommandNames.has(command.name) && command.name !== "noprefix" && !["christmas2026", "christmasstats"].includes(command.name))
                .map(command => command.toJSON()),

            ...client.slashCommands.map(command =>
                command.data.toJSON()
            )
        ];

        await client.application.commands.set(
            commands,
            guildId
        );

        console.log("✅ Slash commands registered successfully.");
    } catch (error) {
        console.error("❌ Slash registration error:", error);
    }
});


// =========================
// LOGIN
// =========================

client
    .login(process.env.TOKEN)
    .then(() => {
        console.log("✅ Discord login successful");
    })
    .catch((err) => {
        console.error(
            "❌ DISCORD LOGIN ERROR:",
            err?.message || String(err)
        );
    });
