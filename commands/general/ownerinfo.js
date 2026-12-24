const { AttachmentBuilder } = require("discord.js");
const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { OWNER_ID } = require("../../utils/entitlements");

const WIDTH = 1200;
const HEIGHT = 600;

function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
}

function glassPanel(ctx, x, y, width, height, radius = 24) {
    roundedRect(ctx, x, y, width, height, radius);
    ctx.fillStyle = "rgba(13, 16, 23, 0.58)";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.stroke();
    ctx.save();
    roundedRect(ctx, x + 2, y + 2, width - 4, height - 4, Math.max(4, radius - 2));
    ctx.clip();
    const sheen = ctx.createLinearGradient(x, y, x + width, y + height);
    sheen.addColorStop(0, "rgba(255,255,255,0.13)");
    sheen.addColorStop(0.35, "rgba(255,255,255,0.025)");
    sheen.addColorStop(1, "rgba(255,255,255,0.005)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, width, height);
    ctx.restore();
}

module.exports = {
    name: "ownerinfo",

    async execute(message, args, client) {
        const owner = await client.users.fetch(OWNER_ID, { force: true }).catch(() => null);
        if (!owner) {
            return message.reply({ content: "I couldn't load the owner's profile right now.", allowedMentions: { parse: [] } });
        }

        const canvas = createCanvas(WIDTH, HEIGHT);
        const ctx = canvas.getContext("2d");

        const bgPath = path.join(__dirname, "../../assets/owner-spiderman-bg.b64");
        const bgBuffer = Buffer.from(fs.readFileSync(bgPath, "utf8").trim(), "base64");
        const background = await loadImage(bgBuffer);
        ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);

        // Darken the collage slightly while keeping the artwork visible.
        ctx.fillStyle = "rgba(5, 7, 12, 0.20)";
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        // Soft vignette for contrast.
        const vignette = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, 150, WIDTH / 2, HEIGHT / 2, 760);
        vignette.addColorStop(0, "rgba(0,0,0,0)");
        vignette.addColorStop(1, "rgba(0,0,0,0.62)");
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        // Main frosted-glass profile panel.
        glassPanel(ctx, 54, 54, 1092, 492, 30);

        const avatarUrl = owner.displayAvatarURL({ extension: "png", size: 512 });
        const avatar = await loadImage(avatarUrl);

        // Avatar ring and image.
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 28;
        ctx.beginPath();
        ctx.arc(260, 282, 117, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.2)";
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.arc(260, 282, 108, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatar, 152, 174, 216, 216);
        ctx.restore();

        ctx.beginPath();
        ctx.arc(260, 282, 113, 0, Math.PI * 2);
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(255,255,255,0.88)";
        ctx.stroke();

        // Owner badge.
        glassPanel(ctx, 155, 422, 210, 48, 18);
        ctx.font = "bold 17px sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText("✦  FARE OWNER  ✦", 260, 452);

        // Name and identity.
        ctx.textAlign = "left";
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.font = "bold 16px sans-serif";
        ctx.fillText("FARE  /  OWNER PROFILE", 440, 166);

        const displayName = owner.globalName || owner.username;
        let nameSize = 58;
        ctx.font = `bold ${nameSize}px sans-serif`;
        while (ctx.measureText(displayName).width > 640 && nameSize > 34) {
            nameSize -= 2;
            ctx.font = `bold ${nameSize}px sans-serif`;
        }
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(displayName, 436, 244);

        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.font = "25px sans-serif";
        ctx.fillText(`@${owner.username}`, 440, 286);

        // Six compact profile widgets.
        const createdAt = new Date(owner.createdTimestamp);
        const accountAgeDays = Math.max(0, Math.floor((Date.now() - owner.createdTimestamp) / 86400000));
        const accountAge = accountAgeDays >= 365
            ? `${Math.floor(accountAgeDays / 365)} years, ${Math.floor((accountAgeDays % 365) / 30)} months`
            : accountAgeDays >= 30
                ? `${Math.floor(accountAgeDays / 30)} months, ${accountAgeDays % 30} days`
                : `${accountAgeDays} days`;

        const widgets = [
            { x: 435, y: 330, label: "ROLE", value: "Owner & Developer" },
            { x: 660, y: 330, label: "PROJECT", value: "Fare" },
            { x: 885, y: 330, label: "DISCORD USER ID", value: owner.id },
            { x: 435, y: 423, label: "ACCOUNT CREATED", value: createdAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) },
            { x: 660, y: 423, label: "ACCOUNT AGE", value: accountAge },
            { x: 885, y: 423, label: "PROFILE TYPE", value: owner.bot ? "Bot Account" : "Discord User" }
        ];

        widgets.forEach((item) => {
            glassPanel(ctx, item.x, item.y, 205, 78, 15);
            ctx.fillStyle = "rgba(255,255,255,0.62)";
            ctx.font = "bold 11px sans-serif";
            ctx.fillText(item.label, item.x + 14, item.y + 27);
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "bold 15px sans-serif";
            let value = item.value;
            while (ctx.measureText(value).width > 177 && Number(ctx.font.match(/(\\d+)px/)[1]) > 11) {
                const size = Number(ctx.font.match(/(\\d+)px/)[1]) - 1;
                ctx.font = `bold ${size}px sans-serif`;
            }
            ctx.fillText(value, item.x + 14, item.y + 54);
        });

        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(255,255,255,0.62)";
        ctx.font = "bold 12px sans-serif";
        ctx.fillText("OFFICIAL FARE PROFILE", 1090, 510);

        const attachment = new AttachmentBuilder(await canvas.encode("png"), { name: "fare-owner.png" });
        return message.reply({ files: [attachment], allowedMentions: { parse: [] } });
    }
};
