const { AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, TextDisplayBuilder, MessageFlags } = require("discord.js");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const path = require("path");
const db = require(process.cwd() + "/database");
const profileDB = require("../../database/profile");
const { getActiveVoiceSeconds } = require("../../utils/voiceTime");
const { hasPremium, isBotOwner, hasServerPremiumBadge } = require("../../utils/entitlements");

const WIDTH = 1200;
const HEIGHT = 720;

function formatVoiceTime(seconds) {
    let remaining = Math.max(0, Math.floor(Number(seconds) || 0));
    const days = Math.floor(remaining / 86400);
    remaining %= 86400;
    const hours = Math.floor(remaining / 3600);
    remaining %= 3600;
    const minutes = Math.floor(remaining / 60);
    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes || !parts.length) parts.push(`${minutes}m`);
    return parts.slice(0, 2).join(" ");
}

function roundedRect(ctx, x, y, width, height, radius = 22) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
}

function panel(ctx, x, y, width, height, accent) {
    roundedRect(ctx, x, y, width, height, 22);
    ctx.fillStyle = "#000000";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.stroke();
}

function infoCard(ctx, x, y, width, height, label, value, accent, valueSize = 21) {
    roundedRect(ctx, x, y, width, height, 14);
    ctx.fillStyle = "#000000";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.stroke();
    ctx.font = "bold 12px sans-serif";
    ctx.fillStyle = "#8FA9C8";
    ctx.fillText(String(label).toUpperCase(), x + 18, y + 25);
    fitText(ctx, value || "Not set", x + 18, y + 56, width - 36, valueSize, "600", "#F4F4F5");
}

function fitText(ctx, value, x, y, maxWidth, size = 25, weight = "600", color = "#FFFFFF") {
    let text = String(value ?? "");
    ctx.font = `${weight} ${size}px sans-serif`;
    while (ctx.measureText(text).width > maxWidth && size > 13) {
        size -= 1;
        ctx.font = `${weight} ${size}px sans-serif`;
    }
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
}

function drawField(ctx, label, value, x, y, maxWidth, accent) {
    ctx.font = "bold 14px sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.48)";
    ctx.fillText(label.toUpperCase(), x, y);
    fitText(ctx, value || "Not set", x, y + 36, maxWidth, 23, "600", "#F4F4F5");
}

async function renderProfile(user, member, data, section, stats, voiceSeconds, requester, badges = []) {
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext("2d");
    const rawTheme = String(data.theme || "").trim().replace(/^#/, "");
    const accent = /^[0-9a-f]{6}$/i.test(rawTheme) ? `#${rawTheme.toUpperCase()}` : "#1E3049";
    const accentText = "#8FA9C8";
    const ownerView = isBotOwner(user.id);

    // Unified pure-black canvas across every profile section.
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Optional user banner as a subtle cover strip.
    if (data.banner) {
        try {
            const bannerUrl = new URL(data.banner);
            if (["http:", "https:"].includes(bannerUrl.protocol)) {
                const banner = await loadImage(bannerUrl.toString());
                ctx.save();
                roundedRect(ctx, 28, 28, WIDTH - 56, 210, 24);
                ctx.clip();
                const scale = Math.max((WIDTH - 56) / banner.width, 210 / banner.height);
                const w = banner.width * scale;
                const h = banner.height * scale;
                ctx.globalAlpha = 0.72;
                ctx.drawImage(banner, 28 + ((WIDTH - 56) - w) / 2, 28 + (210 - h) / 2, w, h);
                ctx.restore();
            }
        } catch {}
    }

    // Header overlay.
    roundedRect(ctx, 28, 28, WIDTH - 56, 210, 24);
    ctx.fillStyle = "rgba(0,0,0,0.48)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const avatarUrl = user.displayAvatarURL({ extension: "png", size: 512 });
    const avatar = await loadImage(avatarUrl);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 28;
    ctx.beginPath();
    ctx.arc(150, 133, 78, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(150, 133, 72, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(avatar, 78, 61, 144, 144);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(150, 133, 75, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.font = "bold 16px sans-serif";
    ctx.fillStyle = accentText;
    ctx.fillText("FARE  /  USER PROFILE", 270, 91);
    fitText(ctx, user.globalName || user.username, 270, 145, 820, 48, "bold");
    fitText(ctx, `@${user.username}`, 272, 181, 760, 21, "500", "rgba(255,255,255,0.62)");

    const sectionLabel = { about: "ABOUT", social: "SOCIAL", stats: "STATISTICS", badges: "BADGES" }[section];
    ctx.textAlign = "right";
    ctx.font = "bold 15px sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.fillText(sectionLabel, WIDTH - 66, 91);
    ctx.textAlign = "left";

    if (section !== "badges") panel(ctx, 28, 260, WIDTH - 56, 400, accent);

    if (section === "about") {
        ctx.font = "bold 25px sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("About", 62, 310);
        infoCard(ctx, 54, 335, 1092, 82, "Bio", data.bio || "Nothing here yet.", accent, 20);
        infoCard(ctx, 54, 435, 340, 82, "Birthday", data.birthday || "Not set", accent);
        infoCard(ctx, 414, 435, 340, 82, "Pronouns", data.pronouns || "Not set", accent);
        ctx.font = "bold 22px sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("Account", 62, 560);
        infoCard(ctx, 54, 578, 340, 66, "Created", new Date(user.createdTimestamp).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), accent, 17);
        infoCard(ctx, 414, 578, 340, 66, "Joined server", member.joinedAt ? member.joinedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Unknown", accent, 17);
        infoCard(ctx, 774, 578, 372, 66, "Top role", member.roles?.highest?.name || "None", accent, 17);
    } else if (section === "social") {
        ctx.font = "bold 25px sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("Social links", 62, 310);
        const links = [
            ["Website", data.website],
            ["Instagram", data.instagram],
            ["YouTube", data.youtube],
            ["Twitter / X", data.twitter],
            ["Twitch", data.twitch]
        ];
        links.forEach((item, index) => {
            const col = index % 2;
            const row = Math.floor(index / 2);
            infoCard(ctx, 54 + col * 552, 335 + row * 96, 540, 78, item[0], item[1] || "Not connected", accent, 18);
        });
    } else if (section === "badges") {
        roundedRect(ctx, 28, 260, WIDTH - 56, 400, 22);
        ctx.fillStyle = "#000000";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.075)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = "bold 25px sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("All Badges", 54, 306);
        ctx.font = "500 13px sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.48)";
        ctx.fillText("Fare community achievements", 54, 329);

        const catalog = [
            { name: "Owner", desc: "Founder and owner of Fare.", file: "152886-frostwhitewinteradonis.png", unlocked: ownerView },
            { name: "Christmas 2026", desc: "Claimed during the Christmas 2026 event.", file: "16_candy_cane.png", unlocked: ownerView || badges.includes("christmas") },
            { name: "Fare Premium", desc: "Active personal Premium.", file: "13_gem.png", unlocked: ownerView || badges.includes("fare_premium") },
            { name: "Server Premium", desc: "Owner of a server with active Server Premium.", file: "07_green_star.png", unlocked: badges.includes("server_premium") },
            { name: "OG", desc: "An early supporter of Fare.", file: "10_gold_medal.png", unlocked: isBotOwner(user.id) },
            { name: "Staff", desc: "Be part of the Fare staff team.", file: "01_tools.png", unlocked: isBotOwner(user.id) },
            { name: "Donor", desc: "Support Fare financially.", file: "02_money_gear.png", unlocked: isBotOwner(user.id) },
            { name: "Contributor", desc: "Make a meaningful contribution.", file: "11_silver_medal.png", unlocked: isBotOwner(user.id) },
            { name: "Bug Hunter", desc: "Report a verified bug.", file: "04_bug.png", unlocked: isBotOwner(user.id) },
            { name: "Verified", desc: "Get verified by Fare.", file: "05_verified_badge.png", unlocked: isBotOwner(user.id) },
            { name: "Server Booster", desc: "Boost the Fare support server.", file: "06_fire.png", unlocked: isBotOwner(user.id) },
            { name: "Winner", desc: "Win a Fare-hosted event.", file: "03_trophy.png", unlocked: isBotOwner(user.id) },
            { name: "Helper", desc: "Help members in the community.", file: "09_light_bulb.png", unlocked: isBotOwner(user.id) },
            { name: "Loyal Member", desc: "Reach a community activity milestone.", file: "15_orange_medal.png", unlocked: isBotOwner(user.id) },
            { name: "The Million", desc: "Special community milestone.", file: "08_party_popper.png", unlocked: isBotOwner(user.id) },
            { name: "Gifter", desc: "Gift a Fare product to another user.", file: "14_gift.png", unlocked: isBotOwner(user.id) }
        ];
        const unlockedBadges = catalog.filter(badge => badge.unlocked);
        const cardW = 260, cardH = 68, gapX = 14, gapY = 10;
        for (let i = 0; i < unlockedBadges.length; i++) {
            const badge = unlockedBadges[i];
            const col = i % 4, row = Math.floor(i / 4);
            const x = 54 + col * (cardW + gapX), y = 350 + row * (cardH + gapY);
            roundedRect(ctx, x, y, cardW, cardH, 12);
            ctx.fillStyle = "#000000";
            ctx.fill();
            ctx.strokeStyle = badge.unlocked ? "rgba(255,255,255,0.17)" : "rgba(255,255,255,0.055)";
            ctx.lineWidth = 1;
            ctx.stroke();
            try {
                const icon = await loadImage(path.join(process.cwd(), "assets", "badges", badge.file));
                ctx.save();
                ctx.globalAlpha = badge.unlocked ? 1 : 0.30;
                ctx.drawImage(icon, x + 10, y + 11, 44, 44);
                ctx.restore();
            } catch (error) {
                console.error("[PROFILE] Badge icon failed:", badge.file, error.message);
            }
            fitText(ctx, badge.name, x + 64, y + 29, 185, 14, "bold", badge.unlocked ? "#FFFFFF" : "rgba(255,255,255,0.62)");
            fitText(ctx, badge.desc, x + 64, y + 47, 185, 9, "500", "rgba(255,255,255,0.48)");
            if (badge.unlocked) {
                ctx.font = "bold 8px sans-serif";
                ctx.fillStyle = "#A9DDB8";
                ctx.fillText("UNLOCKED", x + 64, y + 60);
            }
        }
    } else {
        ctx.font = "bold 25px sans-serif";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("Activity statistics", 62, 310);
        const values = [
            ["Level", Math.floor((Number(stats.xp) || 0) / 100)],
            ["Total XP", Number(stats.xp) || 0],
            ["Messages", Number(stats.messages) || 0],
            ["Voice time", formatVoiceTime(voiceSeconds)]
        ];
        values.forEach((item, index) => {
            const col = index % 2;
            const row = Math.floor(index / 2);
            infoCard(ctx, 54 + col * 552, 345 + row * 135, 540, 104, item[0], item[1], accent, 27);
        });
    }

    ctx.textAlign = "left";
    ctx.font = "bold 13px sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.38)";
    ctx.fillText("FARE", 40, 696);
    ctx.textAlign = "right";
    ctx.fillText(`Requested by ${requester.username}`, WIDTH - 40, 696);

    return new AttachmentBuilder(await canvas.encode("png"), { name: "fare-profile.png" });
}

module.exports = {
    name: "profile",
    aliases: ["pf"],

    async execute(message, args) {
        if (!message.guild) return message.reply("Profiles are only available in servers.");

        const member =
            message.mentions.members.first() ||
            message.guild.members.cache.get(args[0]) ||
            message.member;
        const user = member.user;
        const profile = await profileDB.get(user.id) || {};
        const stats = await db.get(`stats.${user.id}`) || {};
        const voiceSeconds = (Number(stats.voiceSeconds) || 0) + getActiveVoiceSeconds(user.id);

        const premiumActive = await hasPremium(user.id);
        const badges = [];
        if (premiumActive) badges.push("fare_premium");
        if (await db.get(`seasonal_badge_christmas_${user.id}`)) badges.push("christmas");
        if (await hasServerPremiumBadge(user.id, message.client)) badges.push("server_premium");

        const makeProfilePanel = (imageName, selectedSection) => {
            const buttons = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId("about").setLabel("About").setEmoji("<:member2:1514699734038876343>").setStyle(ButtonStyle.Secondary).setDisabled(selectedSection === "about"),
                new ButtonBuilder().setCustomId("social").setLabel("Social").setEmoji("<:link:1514699706788221120>").setStyle(ButtonStyle.Secondary).setDisabled(selectedSection === "social"),
                new ButtonBuilder().setCustomId("stats").setLabel("Stats").setEmoji("<:info:1514699288674828310>").setStyle(ButtonStyle.Secondary).setDisabled(selectedSection === "stats"),
                new ButtonBuilder().setCustomId("badges").setLabel("Badges").setEmoji("<:hat:1514699954264998041>").setStyle(ButtonStyle.Secondary).setDisabled(selectedSection === "badges")
            );
            const container = new ContainerBuilder()
                .setAccentColor(0x1E3049)
                .addMediaGalleryComponents(
                    new MediaGalleryBuilder().addItems(
                        new MediaGalleryItemBuilder().setURL(`attachment://${imageName}`)
                    )
                );
            return container.addActionRowComponents(buttons);
        };

        const initialImage = await renderProfile(user, member, profile, "about", stats, voiceSeconds, message.author, badges);
        const msg = await message.reply({
            files: [initialImage],
            components: [makeProfilePanel("fare-profile.png", "about")],
            flags: MessageFlags.IsComponentsV2,
            allowedMentions: { parse: [] }
        });

        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on("collect", async interaction => {
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({
                    content: "This menu isn't yours.",
                    ephemeral: true
                });
            }

            try {
                const section = interaction.customId;
                if (!["about", "social", "stats", "badges"].includes(section)) return;

                const freshProfile = await profileDB.get(user.id) || {};
                const freshStats = await db.get(`stats.${user.id}`) || {};
                const freshVoiceSeconds = (Number(freshStats.voiceSeconds) || 0) + getActiveVoiceSeconds(user.id);
                const image = await renderProfile(user, member, freshProfile, section, freshStats, freshVoiceSeconds, message.author, badges);

                await interaction.update({
                    files: [image],
                    attachments: [],
                    components: [makeProfilePanel("fare-profile.png", section)],
                    flags: MessageFlags.IsComponentsV2,
                    allowedMentions: { parse: [] }
                });
            } catch (error) {
                console.error("[PROFILE] Failed to render profile:", error);
                if (!interaction.replied && !interaction.deferred) {
                    await interaction.reply({ content: "I couldn't update this profile image. Please try again.", ephemeral: true });
                }
            }
        });

        collector.on("end", async () => {
            try {
                const disabledPanel = makeProfilePanel("fare-profile.png", "about");
                disabledPanel.components[disabledPanel.components.length - 1].components.forEach(button => button.setDisabled(true));
                await msg.edit({ components: [disabledPanel] });
            } catch {}
        });
    }
};
