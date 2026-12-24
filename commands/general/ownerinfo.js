const { AttachmentBuilder } = require("discord.js");
const { createCanvas, loadImage } = require("@napi-rs/canvas");
const { OWNER_ID } = require("../../utils/entitlements");

const WIDTH = 1200;
const HEIGHT = 600;

function roundedRect(ctx, x, y, width, height, radius) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
}

module.exports = {
    name: "ownerinfo",

    async execute(message, args, client) {
        const owner = await client.users.fetch(OWNER_ID, { force: true }).catch(() => null);
        if (!owner) {
            return message.reply({
                content: "I couldn't load the owner's profile right now.",
                allowedMentions: { parse: [] }
            });
        }

        const canvas = createCanvas(WIDTH, HEIGHT);
        const ctx = canvas.getContext("2d");

        // Deep charcoal background with subtle atmospheric lighting.
        const background = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
        background.addColorStop(0, "#090A0D");
        background.addColorStop(0.55, "#15171D");
        background.addColorStop(1, "#08090C");
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        const glow = ctx.createRadialGradient(930, 120, 20, 930, 120, 520);
        glow.addColorStop(0, "rgba(125, 145, 180, 0.18)");
        glow.addColorStop(1, "rgba(125, 145, 180, 0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);

        // Main glass-like card.
        roundedRect(ctx, 42, 42, WIDTH - 84, HEIGHT - 84, 30);
        ctx.fillStyle = "rgba(20, 22, 28, 0.88)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
        ctx.stroke();

        // Accent line.
        const accent = ctx.createLinearGradient(90, 0, 1110, 0);
        accent.addColorStop(0, "rgba(255,255,255,0)");
        accent.addColorStop(0.45, "rgba(210,220,240,0.75)");
        accent.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = accent;
        ctx.fillRect(90, 88, 1020, 2);

        // Avatar.
        const avatar = await loadImage(owner.displayAvatarURL({ extension: "png", size: 512 }));
        ctx.save();
        ctx.beginPath();
        ctx.arc(245, 292, 116, 0, Math.PI * 2);
        ctx.closePath();
        ctx.fillStyle = "#252933";
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = "rgba(235, 240, 250, 0.82)";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(245, 292, 108, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(avatar, 137, 184, 216, 216);
        ctx.restore();

        // Small owner marker.
        roundedRect(ctx, 150, 430, 190, 42, 21);
        ctx.fillStyle = "#E6E9EF";
        ctx.fill();
        ctx.font = "bold 17px sans-serif";
        ctx.fillStyle = "#111319";
        ctx.textAlign = "center";
        ctx.fillText("FARE OWNER", 245, 457);

        // Profile text.
        ctx.textAlign = "left";
        ctx.fillStyle = "#AAB0BC";
        ctx.font = "bold 18px sans-serif";
        ctx.fillText("FARE  /  OWNER PROFILE", 430, 165);

        const displayName = owner.globalName || owner.username;
        ctx.fillStyle = "#F4F5F8";
        ctx.font = "bold 58px sans-serif";
        let nameSize = 58;
        while (ctx.measureText(displayName).width > 650 && nameSize > 34) {
            nameSize -= 2;
            ctx.font = `bold ${nameSize}px sans-serif`;
        }
        ctx.fillText(displayName, 430, 245);

        ctx.fillStyle = "#AEB4C0";
        ctx.font = "25px sans-serif";
        ctx.fillText(`@${owner.username}`, 434, 290);

        // Divider.
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.fillRect(430, 330, 650, 1);

        const fields = [
            { label: "ROLE", value: "Owner & Developer" },
            { label: "PROJECT", value: "Fare" },
            { label: "DISCORD MEMBER SINCE", value: new Date(owner.createdTimestamp).toLocaleDateString("en-US", { month: "long", year: "numeric" }) }
        ];

        fields.forEach((field, index) => {
            const x = 435 + index * 225;
            ctx.fillStyle = "#858D9B";
            ctx.font = "bold 13px sans-serif";
            ctx.fillText(field.label, x, 385);
            ctx.fillStyle = "#ECEEF3";
            ctx.font = "bold 19px sans-serif";
            ctx.fillText(field.value, x, 420);
        });

        ctx.textAlign = "right";
        ctx.fillStyle = "#737B89";
        ctx.font = "14px sans-serif";
        ctx.fillText("OFFICIAL FARE PROFILE", 1080, 490);

        const attachment = new AttachmentBuilder(await canvas.encode("png"), {
            name: "fare-owner.png"
        });

        return message.reply({
            files: [attachment],
            allowedMentions: { parse: [] }
        });
    }
};
