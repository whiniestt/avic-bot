const { randomBytes, createHash } = require("node:crypto");
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder,
  TextInputStyle, EmbedBuilder
} = require("discord.js");
const db = require("../database");
const ent = require("./entitlements");

const COLOR = 0x2B2D31;
const CODE_KEY = "fare_entitlement_codes";
const TYPES = {
  premium: { label: "Premium", key: "premium_", durations: ent.PREMIUM_DURATIONS },
  noprefix: { label: "No Prefix", key: "noprefix_", durations: ent.NO_PREFIX_DURATIONS },
  serverpremium: { label: "Server Premium", key: "serverpremium_", durations: ent.PREMIUM_DURATIONS }
};
const hashCode = code => createHash("sha256").update(String(code).trim().toUpperCase()).digest("hex");
const date = value => value == null ? "Lifetime" : new Date(value).toLocaleString("en-US", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" });
const grantKey = (type, id) => TYPES[type].key + id;

function embed(title, description) {
  return new EmbedBuilder().setColor(COLOR).setTitle(title).setDescription(description).setFooter({ text: "Fare • Entitlements" }).setTimestamp();
}
function durationMs(duration) {
  const match = duration.match(/^(1|3|6)m$/);
  return match ? Number(match[1]) : null;
}
function makeCode() {
  return "FARE-" + randomBytes(5).toString("hex").toUpperCase().match(/.{1,5}/g).join("-");
}
function addCalendarMonths(timestamp, months) {
  const current = new Date(timestamp);
  const target = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + months, 1));
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(current.getUTCDate(), lastDay),
    current.getUTCHours(), current.getUTCMinutes(), current.getUTCSeconds(), current.getUTCMilliseconds());
}
function mergeGrant(existing, duration) {
  const now = Date.now();
  const months = durationMs(duration);
  const grantedAt = existing?.grantedAt || now;

  // Lifetime access can never be downgraded by redeeming a timed code.
  if (duration === "lifetime" || (existing && existing.expiresAt === null)) {
    return { duration: "lifetime", grantedAt, updatedAt: now, expiresAt: null, notifiedExpired: false };
  }

  // Timed codes stack from the current expiry when the grant is still active.
  const base = existing && Number(existing.expiresAt) > now ? Number(existing.expiresAt) : now;
  return {
    duration: months === 1 ? "1m" : months === 3 ? "3m" : "6m",
    grantedAt,
    updatedAt: now,
    expiresAt: addCalendarMonths(base, months),
    notifiedExpired: false
  };
}
async function activate(type, userId, duration, ownerId = null) {
  if (type === "serverpremium") return ent.activateServerPremium(userId, ownerId, duration);
  const key = grantKey(type, userId);
  const old = await db.get(key);
  const grant = mergeGrant(old && typeof old === "object" ? old : null, duration);
  await db.set(key, grant);
  return grant;
}
async function createCode(type, duration) {
  const record = await db.get(CODE_KEY) || {};
  let code;
  do { code = makeCode(); } while (record[hashCode(code)]);
  record[hashCode(code)] = { type, duration, createdAt: Date.now(), redeemed: false };
  await db.set(CODE_KEY, record);
  return code;
}
async function redeem(interaction, type, code) {
  const codes = await db.get(CODE_KEY) || {};
  const digest = hashCode(code);
  const entry = codes[digest];
  if (!entry || entry.redeemed || entry.type !== type) {
    return interaction.reply({ embeds: [embed("Invalid code", "That code is invalid, already used, or belongs to a different entitlement.")], ephemeral: true });
  }
  // Mark before granting so a code can never be redeemed twice.
  entry.redeemed = true;
  entry.redeemedBy = interaction.user.id;
  entry.redeemedAt = Date.now();
  codes[digest] = entry;
  await db.set(CODE_KEY, codes);
  const grant = await activate(type, interaction.user.id, entry.duration);
  const expires = grant.expiresAt == null ? "Lifetime" : date(grant.expiresAt);
  await interaction.reply({ embeds: [embed(type === "premium" ? "Premium activated" : "No Prefix activated",
    `Your **${TYPES[type].label}** access is now active.\n\n**Duration:** ${ent.formatDuration(entry.duration)}\n**Expires:** ${expires}\n\nThank you for choosing Fare.`)], ephemeral: true });
  await sendNotice(interaction.user, type, "activated", grant).catch(() => {});
}
async function sendServerPremiumNotice(user, guild, state, grant) {
  const expired = state === "expired";
  const title = expired ? "Server Premium Expired" : "Server Premium Activated";
  const expiry = grant.expiresAt == null ? "Lifetime" : date(grant.expiresAt);
  const description = expired
    ? "**Server:** " + guild.name + "\n**Server ID:** " + guild.id + "\n\nThe Server Premium subscription for this server has expired. Its premium benefits are no longer active."
    : "**Server:** " + guild.name + "\n**Server ID:** " + guild.id + "\n**Duration:** " + ent.formatDuration(grant.duration) + "\n**Expires:** " + expiry + "\n\nAll three Server Premium benefits are now active for the server.";
  const supportRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setLabel("Support Server").setStyle(ButtonStyle.Link).setURL("https://discord.gg/rgvaneUnDe")
  );
  await user.send({ embeds: [embed(title, description)], components: [supportRow] });
}
async function sendNotice(user, type, state, grant) {
  const title = state === "activated"
    ? `${TYPES[type].label} Activated`
    : state === "removed"
      ? `${TYPES[type].label} Access Removed`
      : `${TYPES[type].label} Expired`;
  const description = state === "activated"
    ? `Your **${TYPES[type].label}** access has been activated.\n\n**Duration:** ${ent.formatDuration(grant.duration)}\n**Expiry:** ${grant.expiresAt == null ? "Lifetime" : date(grant.expiresAt)}\n\nThanks for being part of Fare.`
    : state === "removed"
      ? `Your **${TYPES[type].label}** access has been removed by a Fare owner. If you think this was a mistake, please contact the support team.`
      : `Your **${TYPES[type].label}** access has expired. You can redeem another code whenever you have one.`;
  const supportRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel("Support Server")
      .setStyle(ButtonStyle.Link)
      .setURL("https://discord.gg/rgvaneUnDe")
  );
  await user.send({ embeds: [embed(title, description)], components: [supportRow] });
}
async function redeemServerPremium(interaction, serverId, code) {
  serverId = String(serverId).trim();
  if (!/^\d{17,20}$/.test(serverId)) {
    return interaction.reply({ embeds: [embed("Invalid server ID", "Enter the numeric ID of the Discord server you want to activate.")], ephemeral: true });
  }
  let guild;
  try {
    guild = await interaction.client.guilds.fetch({ guild: serverId, force: true });
  } catch {
    return interaction.reply({ embeds: [embed("Server not found", "Fare must be in the server you want to activate. Check the ID and make sure Fare has been invited there.")], ephemeral: true });
  }
  if (guild.ownerId !== interaction.user.id) {
    return interaction.reply({ embeds: [embed("Server owner only", "The account submitting this form must own the server ID entered. No code has been used.")], ephemeral: true });
  }
  const codes = await db.get(CODE_KEY) || {};
  const digest = hashCode(code);
  const entry = codes[digest];
  if (!entry || entry.redeemed || entry.type !== "serverpremium") {
    return interaction.reply({ embeds: [embed("Invalid code", "That Server Premium code is invalid, already used, or not a Server Premium code.")], ephemeral: true });
  }
  entry.redeemed = true;
  entry.redeemedBy = interaction.user.id;
  entry.redeemedGuildId = guild.id;
  entry.redeemedAt = Date.now();
  codes[digest] = entry;
  await db.set(CODE_KEY, codes);
  const grant = await activate("serverpremium", guild.id, entry.duration, interaction.user.id);
  const expires = grant.expiresAt == null ? "Lifetime" : date(grant.expiresAt);
  await interaction.reply({ embeds: [embed("Server Premium activated",
    "**Server:** " + guild.name + "\n**Server ID:** " + guild.id + "\n**Activated by:** <@" + interaction.user.id + ">\n**Duration:** " + ent.formatDuration(entry.duration) + "\n**Expires:** " + expires + "\n\nAll three Server Premium benefits are now available throughout this server.")],
    ephemeral: true, allowedMentions: { users: [interaction.user.id], parse: [] } });
  await sendServerPremiumNotice(interaction.user, guild, "activated", grant).catch(error =>
    console.warn("[ENTITLEMENT] Server Premium activation DM unavailable:", error?.message || String(error))
  );
}
async function handleInteraction(interaction) {
  if (interaction.isButton() && interaction.customId === "fare_ent_server_info") {
    const modal = new ModalBuilder().setCustomId("fare_ent_server_redeem").setTitle("Activate Server Premium");
    const serverInput = new TextInputBuilder().setCustomId("server_id").setLabel("Discord server ID").setStyle(TextInputStyle.Short).setRequired(true).setMinLength(17).setMaxLength(20).setPlaceholder("Enter the server ID");
    const codeInput = new TextInputBuilder().setCustomId("code").setLabel("Server Premium code").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40).setPlaceholder("FARE-XXXXX-XXXXX");
    modal.addComponents(new ActionRowBuilder().addComponents(serverInput), new ActionRowBuilder().addComponents(codeInput));
    return interaction.showModal(modal);
  }
  if (interaction.isModalSubmit() && interaction.customId === "fare_ent_server_redeem") {
    return redeemServerPremium(interaction, interaction.fields.getTextInputValue("server_id"), interaction.fields.getTextInputValue("code"));
  }
  if (interaction.isButton() && interaction.customId === "fare_ent_benefits") {
    const benefits = embed("Fare • Premium Benefits",
      "### **User Premium** <:premium:0>\n" +
      "-# Your personal perks follow you across every server where Fare is available.\n" +
      "**__Included perks__**\n" +
      "- **No Prefix access** — use Fare commands without typing `,`.\n" +
      "- **Bonus Giveaway Entry** — get **+1 extra entry** in supported giveaways.\n" +
      "- **Premium Profile Badge** — show your Premium status on your profile.\n" +
      "- **Priority Support** — get priority assistance from the Fare team.\n\n" +
      "### **Server Premium**\n" +
      "-# Unlock server-wide features for your community. All members can use the enabled server perks.\n" +
      "**__Included perks__**\n" +
      "- **Server Customization** — customize your server with `,customize`.\n" +
      "- **Enhanced Giveaways** — increase the active giveaway limit from **10 to 25**.\n" +
      "- **Premium Music System** — unlock Fare music commands in your server.\n\n" +
      "### **No Prefix**\n" +
      "-# A standalone personal entitlement. Use Fare commands without the prefix across servers.\n\n" +
      "**__Good to know__**\n" +
      "- User Premium is personal and follows your account.\n" +
      "- Server Premium applies to one server and is activated by that server's owner.\n" +
      "- User Premium already includes No Prefix access."
    );
    return interaction.reply({ embeds: [benefits], ephemeral: true });
  }

  if (interaction.isButton() && interaction.customId.startsWith("fare_ent_delete_message:")) {
    const ownerId = interaction.customId.split(":")[1];
    if (interaction.user.id !== ownerId) {
      return interaction.reply({ content: "Only the person who opened this command can delete this message.", ephemeral: true });
    }
    await interaction.deferUpdate();
    return interaction.message.delete().catch(() => {});
  }
  if (interaction.isButton() && interaction.customId.startsWith("fare_ent_open:")) {
    const type = interaction.customId.split(":")[1];
    if (!TYPES[type]) return;
    const modal = new ModalBuilder().setCustomId(`fare_ent_redeem:${type}`).setTitle(`Redeem ${TYPES[type].label}`);
    const input = new TextInputBuilder().setCustomId("code").setLabel("Enter your redemption code").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(40).setPlaceholder("FARE-XXXXX-XXXXX");
    modal.addComponents(new ActionRowBuilder().addComponents(input));
    return interaction.showModal(modal);
  }
  if (interaction.isModalSubmit() && interaction.customId.startsWith("fare_ent_redeem:")) {
    const type = interaction.customId.split(":")[1];
    if (!TYPES[type]) return;
    return redeem(interaction, type, interaction.fields.getTextInputValue("code"));
  }
}
async function ownerDm(message) {
  if (message.guild || !ent.isBotOwner(message.author.id)) return false;
  const parts = message.content.trim().split(/\s+/);
  const type = parts[0]?.toLowerCase();
  if (!TYPES[type]) return false;
  const action = parts[1]?.toLowerCase();

  if (type === "serverpremium") {
    if (TYPES.serverpremium.durations.includes(action)) {
      const code = await createCode("serverpremium", action);
      await message.reply({ embeds: [embed("Server Premium code generated", "**Duration:** " + ent.formatDuration(action) + "\n\n||`" + code + "`||\n\nThe code can be redeemed once. The activation form verifies ownership of the server ID entered.")] });
      return true;
    }
    await message.reply("Use serverpremium 1m|3m|6m|lifetime in DMs to generate a one-time activation code.");
    return true;
  }
  if (action === "list") return showList(message, type);
  if (action === "info" && /^\d{17,20}$/.test(parts[2] || "")) return showInfo(message, type, parts[2]);
  if (action === "remove" && /^\d{17,20}$/.test(parts[2] || "")) {
    const userId = parts[2];
    const key = grantKey(type, userId);
    const existing = await db.get(key);
    const active = existing === true ||
      Boolean(existing && typeof existing === "object" && !Array.isArray(existing) &&
        Object.prototype.hasOwnProperty.call(existing, "expiresAt") &&
        (existing.expiresAt === null ||
          (Number.isFinite(Number(existing.expiresAt)) && Number(existing.expiresAt) > Date.now())));

    if (!active) {
      const status = existing ? "The saved entitlement is already expired or inactive." : "This user has no saved grant for this entitlement.";
      await message.reply({
        embeds: [embed("No active access found", `Cannot remove **${TYPES[type].label}** access for <@${userId}> (\`${userId}\`).\n\n${status}\n\nNo changes were made and no removal DM was sent.`)]
      });
      return true;
    }

    await db.delete(key);
    let dmSent = false;
    try {
      const user = await message.client.users.fetch(userId);
      await sendNotice(user, type, "removed", null);
      dmSent = true;
    } catch (error) {
      console.warn("[ENTITLEMENT] Removal DM unavailable:", error?.message || String(error));
    }
    await message.reply({ embeds: [embed("Access removed", `${TYPES[type].label} access removed for \`${userId}\`. Other entitlement types are unchanged.\n\n**User DM:** ${dmSent ? "Sent" : "Could not be delivered"}`)] });
    return true;
  }
  if (TYPES[type].durations.includes(action)) {
    const code = await createCode(type, action);
    await message.reply({ embeds: [embed("Redemption code generated", `**Type:** ${TYPES[type].label}\n**Duration:** ${ent.formatDuration(action)}\n\n||\`${code}\`||\n\nThis code can be redeemed once.`)] });
    return true;
  }
  await message.reply("Use `premium 1m|3m|6m|lifetime`, `noprefix 1m|3m|lifetime`, or the `list`, `info USER_ID`, and `remove USER_ID` subcommands.");
  return true;
}
async function showInfo(message, type, id) {
  const grant = await db.get(grantKey(type, id));
  let user = null;
  try { user = await message.client.users.fetch(id); } catch {}
  const active = Boolean(grant && typeof grant === "object" && (grant.expiresAt === null || Number(grant.expiresAt) > Date.now()));
  const desc = grant ? `**Member:** ${user ? user.tag : "Unknown user"} (\`${id}\`)\n**Status:** ${active ? "Active" : "Expired"}\n**Duration:** ${ent.formatDuration(grant.duration || "legacy")}\n**Activated:** ${date(grant.grantedAt)}\n**Expires:** ${grant.expiresAt == null ? "Lifetime" : date(grant.expiresAt)}` : `No ${TYPES[type].label} record found for \`${id}\`.`;
  await message.reply({ embeds: [embed(`${TYPES[type].label} member info`, desc)] });
}
async function showList(message, type) {
  const all = await db.all();
  const rows = all.filter(x => String(x.id).startsWith(TYPES[type].key) && x.value && typeof x.value === "object")
    .map(x => ({ id: String(x.id).slice(TYPES[type].key.length), grant: x.value }));
  const lines = [];
  for (const item of rows) {
    let name = "Unknown user";
    try { const u = await message.client.users.fetch(item.id); name = u.tag || u.username; } catch {}
    const active = item.grant.expiresAt == null || Number(item.grant.expiresAt) > Date.now();
    lines.push(`• **${name}** — \`${item.id}\`\n  **${active ? "Active" : "Expired"}** · ${ent.formatDuration(item.grant.duration || "legacy")}\n  Activated: ${date(item.grant.grantedAt)} · ${item.grant.expiresAt == null ? "Lifetime" : "Expires: " + date(item.grant.expiresAt)}`);
  }
  const pageSize = 8;
  const pages = [];
  for (let i = 0; i < lines.length; i += pageSize) pages.push(lines.slice(i, i + pageSize));
  if (!pages.length) pages.push(["No members found."]);
  let page = 0;
  const make = () => ({ embeds: [embed(`${TYPES[type].label} members`, pages[page].join("\n\n")).setFooter({ text: `${rows.length} members · Page ${page + 1}/${pages.length}` })],
    components: pages.length > 1 ? [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("fare_ent_prev").setLabel("Previous").setStyle(ButtonStyle.Secondary).setDisabled(page === 0),
      new ButtonBuilder().setCustomId("fare_ent_next").setLabel("Next").setStyle(ButtonStyle.Secondary).setDisabled(page === pages.length - 1),
      new ButtonBuilder().setCustomId("fare_ent_delete").setEmoji("<:delete:1533526007112400956>").setStyle(ButtonStyle.Secondary)
    )] : [] });
  const sent = await message.reply(make());
  if (pages.length > 1) {
    const collector = sent.createMessageComponentCollector({ time: 5 * 60 * 1000, filter: i => i.user.id === message.author.id });
    collector.on("collect", async i => {
      if (i.customId === "fare_ent_delete") { collector.stop(); return sent.delete().catch(() => {}); }
      page = Math.max(0, Math.min(pages.length - 1, page + (i.customId === "fare_ent_next" ? 1 : -1)));
      await i.update(make());
    });
    collector.on("end", () => sent.edit({ components: [] }).catch(() => {}));
  }
  return true;
}
async function checkExpirations(client) {
  const all = await db.all();
  // Server Premium expiry notices go to the account that redeemed the code.
  for (const row of all) {
    if (!String(row.id).startsWith(TYPES.serverpremium.key)) continue;
    const grant = row.value;
    if (!grant || typeof grant !== "object" || grant.expiresAt == null ||
        Number(grant.expiresAt) > Date.now() || grant.notifiedExpired) continue;
    grant.notifiedExpired = true;
    await db.set(row.id, grant);
    try {
      const guildId = String(row.id).slice(TYPES.serverpremium.key.length);
      let guild = null;
      try { guild = await client.guilds.fetch(guildId); } catch {}
      const userId = grant.activatedBy;
      if (userId) {
        const user = await client.users.fetch(String(userId));
        await sendServerPremiumNotice(user, guild || { id: guildId, name: "Your server" }, "expired", grant);
      }
    } catch (error) {
      console.warn("[ENTITLEMENT] Server Premium expiry DM unavailable:", error?.message || String(error));
    }
  }
  for (const type of Object.keys(TYPES)) {
    if (type === "serverpremium") continue;
    for (const row of all) {
      if (!String(row.id).startsWith(TYPES[type].key)) continue;
      const grant = row.value;
      if (!grant || typeof grant !== "object" || grant.expiresAt == null || Number(grant.expiresAt) > Date.now() || grant.notifiedExpired) continue;
      grant.notifiedExpired = true;
      await db.set(row.id, grant);
      try {
        const user = await client.users.fetch(String(row.id).slice(TYPES[type].key.length));
        await sendNotice(user, type, "expired", grant);
      } catch (error) {
        console.warn("[ENTITLEMENT] Expiry DM unavailable:", error?.message || String(error));
      }
    }
  }
}
function startExpiryWatcher(client) {
  const run = () => checkExpirations(client).catch(error => console.error("[ENTITLEMENT EXPIRY]", error));
  run();
  setInterval(run, 60 * 1000);
}
module.exports = { handleInteraction, ownerDm, startExpiryWatcher, redeemServerPremium };
