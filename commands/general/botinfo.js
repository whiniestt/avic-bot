const os = require("os");
const {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ContainerBuilder,
    SectionBuilder,
    SeparatorBuilder,
    TextDisplayBuilder,
    ThumbnailBuilder,
    MessageFlags
} = require("discord.js");
const { version: discordJsVersion } = require("discord.js");
const { OWNER_IDS } = require("../../utils/entitlements");

const GREY = 0x2B2D31;
const INVITE_URL = "https://discord.com/oauth2/authorize?client_id=1514506916993306744&permissions=8&scope=bot%20applications.commands";
const SUPPORT_URL = "https://discord.gg/rgvaneUnDe";

function duration(seconds) {
    const value = Math.max(0, Math.floor(seconds));
    const days = Math.floor(value / 86400);
    const hours = Math.floor((value % 86400) / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const secs = value % 60;
    return [days ? `${days}d` : null, hours ? `${hours}h` : null, minutes ? `${minutes}m` : null, `${secs}s`]
        .filter(Boolean).join(" ");
}

function mb(bytes) {
    return (bytes / 1024 / 1024).toFixed(1);
}

function getStats(client) {
    const guilds = client.guilds.cache;
    const uniqueCommands = new Set(client.commands.values());
    const users = guilds.reduce((total, guild) => total + (guild.memberCount || 0), 0);
    const channels = client.channels.cache.size;
    const memory = process.memoryUsage();
    const shards = [...client.ws.shards.values()];

    return {
        guilds: guilds.size,
        users,
        channels,
        commands: uniqueCommands.size,
        slash: client.slashCommands?.size || 0,
        ping: Number.isFinite(client.ws.ping) ? client.ws.ping : 0,
        uptime: duration(process.uptime()),
        memory,
        shards,
        shardCount: client.ws.shards.size
    };
}

function pageText(page, client, stats) {
    const bot = client.user;
    const botCreated = Math.floor(bot.createdTimestamp / 1000);
    const owners = OWNER_IDS.map(id => `<@${id}>`).join(" · ");

    const pages = {
        overview: `## Fare
A multipurpose Discord bot built for **moderation, security, utility, automation and community management**.

🟢 **Service Status:** Online
🌐 **Servers:** \`${stats.guilds.toLocaleString()}\`
👥 **Users:** \`${stats.users.toLocaleString()}\`
📡 **Websocket:** \`${stats.ping}ms\`
⏱️ **Uptime:** \`${stats.uptime}\`

**Bot Profile**
- **Username:** ${bot.username}
- **Bot ID:** \`${bot.id}\`
- **Created:** <t:${botCreated}:D>
- **Commands loaded:** \`${stats.commands}\`

*Built to make Discord server management simpler.*`,

        usage: `## Usage & Reach
A live snapshot of Fare's current reach.

🌐 **Servers:** \`${stats.guilds.toLocaleString()}\`
👥 **Users:** \`${stats.users.toLocaleString()}\`
💬 **Cached Channels:** \`${stats.channels.toLocaleString()}\`

**Command System**
- **Prefix:** \`,\`
- **Prefix command modules:** \`${stats.commands}\`
- **Slash commands:** \`${stats.slash}\`

Use \`,help\` or \`/help\` to explore available commands.`,

        performance: `## Performance
Current process and gateway metrics.

🟢 **Gateway:** ${client.ws.status === 0 ? "Connected" : "Reconnecting"}
📶 **Latency:** \`${stats.ping}ms\`
⏱️ **Process Uptime:** \`${stats.uptime}\`

**Memory Usage**
- **RSS:** \`${mb(stats.memory.rss)} MB\`
- **Heap Used:** \`${mb(stats.memory.heapUsed)} MB\`
- **Heap Total:** \`${mb(stats.memory.heapTotal)} MB\`
- **External:** \`${mb(stats.memory.external)} MB\`

**Gateway**
- **Active shards:** \`${stats.shardCount}\`
 - **Shard IDs:** ${stats.shards.length ? stats.shards.map(shard => String(shard.id)).join(", ") : "Unavailable"}`,

        commands: `## Commands Overview
Fare's command system at a glance.

⚙️ **Loaded Prefix Modules:** \`${stats.commands}\`
⌨️ **Slash Commands:** \`${stats.slash}\`
🧩 **Total Registered Entries:** \`${(stats.commands + stats.slash).toLocaleString()}\`

**How to use**
- Prefix commands start with \`,\`
- Slash commands are available from Discord's command picker.
- Run \`,help\` for the full command directory.

*Counts represent unique loaded command modules, not aliases.*`,

        team: `## The Team
The people behind Fare.

**Owners & Developers**
${owners}

**Project**
- **Name:** Fare
- **Application:** \`${bot.id}\`
- **Support:** Join the support server for help, suggestions and updates.

*Team information reflects the bot's configured owner list.*`,

        node: `## Runtime & Environment
Technical information about Fare's runtime.

🟢 **Runtime:** Node.js \`${process.version}\`
📦 **Discord.js:** \`v${discordJsVersion}\`
🖥️ **Platform:** \`${process.platform}\`
🏗️ **Architecture:** \`${process.arch}\`
⚙️ **CPU Cores:** \`${os.cpus().length}\`
🌐 **Gateway Shards:** \`${stats.shardCount}\`

**Process**
- **Process ID:** \`${process.pid}\`
- **Started:** <t:${Math.floor((Date.now() - process.uptime() * 1000) / 1000)}:R>
- **System Uptime:** \`${duration(os.uptime())}\`

*Runtime values are read directly from the host process.*`
    };

    return pages[page] || pages.overview;
}

function makeComponents(page, client, stats, requester) {
    const container = new ContainerBuilder()
        .setAccentColor(GREY)
        .addSectionComponents(
            new SectionBuilder()
                .addTextDisplayComponents(
                    new TextDisplayBuilder().setContent(pageText(page, client, stats))
                )
                .setThumbnailAccessory(
                    new ThumbnailBuilder().setURL(client.user.displayAvatarURL({ extension: "png", size: 256 }))
                )
        )
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(`-# Requested by ${requester.username} · Fare Bot Information`)
        );

    const linkRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setLabel("Invite Fare").setStyle(ButtonStyle.Link).setURL(INVITE_URL),
        new ButtonBuilder().setLabel("Support Server").setStyle(ButtonStyle.Link).setURL(SUPPORT_URL)
    );

    const tab = (id, label, active) => new ButtonBuilder()
        .setCustomId(`fare_botinfo:${id}`)
        .setLabel(label)
        .setStyle(active ? ButtonStyle.Primary : ButtonStyle.Secondary);

    const rowOne = new ActionRowBuilder().addComponents(
        tab("overview", "Overview", page === "overview"),
        tab("usage", "Usage", page === "usage"),
        tab("performance", "Performance", page === "performance")
    );
    const rowTwo = new ActionRowBuilder().addComponents(
        tab("commands", "Commands", page === "commands"),
        tab("team", "Team", page === "team"),
        tab("node", "Node", page === "node")
    );

    return { components: [container, linkRow, rowOne, rowTwo], flags: MessageFlags.IsComponentsV2 };
}

module.exports = {
    name: "botinfo",

    async execute(message, args, client) {
        const stats = getStats(client);
        const reply = await message.reply({
            ...makeComponents("overview", client, stats, message.author),
            allowedMentions: { parse: [] }
        });

        const collector = reply.createMessageComponentCollector({
            time: 5 * 60 * 1000,
            filter: interaction => interaction.customId.startsWith("fare_botinfo:")
        });

        collector.on("collect", async interaction => {
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({ content: "Only the person who requested this menu can use it.", ephemeral: true });
            }
            const page = interaction.customId.split(":")[1];
            const validPages = ["overview", "usage", "performance", "commands", "team", "node"];
            if (!validPages.includes(page)) {
                return interaction.deferUpdate().catch(() => {});
            }

            await interaction.update({
                ...makeComponents(page, client, getStats(client), message.author),
                allowedMentions: { parse: [] }
            }).catch(() => {});
        });

        collector.on("end", async () => {
            const disabledRows = [
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setLabel("Invite Fare").setStyle(ButtonStyle.Link).setURL(INVITE_URL),
                    new ButtonBuilder().setLabel("Support Server").setStyle(ButtonStyle.Link).setURL(SUPPORT_URL)
                ),
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId("fare_botinfo:overview").setLabel("Overview").setStyle(ButtonStyle.Secondary).setDisabled(true),
                    new ButtonBuilder().setCustomId("fare_botinfo:usage").setLabel("Usage").setStyle(ButtonStyle.Secondary).setDisabled(true),
                    new ButtonBuilder().setCustomId("fare_botinfo:performance").setLabel("Performance").setStyle(ButtonStyle.Secondary).setDisabled(true)
                ),
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId("fare_botinfo:commands").setLabel("Commands").setStyle(ButtonStyle.Secondary).setDisabled(true),
                    new ButtonBuilder().setCustomId("fare_botinfo:team").setLabel("Team").setStyle(ButtonStyle.Secondary).setDisabled(true),
                    new ButtonBuilder().setCustomId("fare_botinfo:node").setLabel("Node").setStyle(ButtonStyle.Secondary).setDisabled(true)
                )
            ];
            const finalContainer = new ContainerBuilder()
                .setAccentColor(GREY)
                .addSectionComponents(
                    new SectionBuilder()
                        .addTextDisplayComponents(new TextDisplayBuilder().setContent(pageText("overview", client, getStats(client))))
                        .setThumbnailAccessory(new ThumbnailBuilder().setURL(client.user.displayAvatarURL({ extension: "png", size: 256 })))
                )
                .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
                .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# Requested by ${message.author.username} · Menu expired`));

            await reply.edit({ components: [finalContainer, ...disabledRows] }).catch(() => {});
        });
    }
};
