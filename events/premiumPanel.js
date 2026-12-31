const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder,
  TextInputStyle, EmbedBuilder, ChannelType, PermissionFlagsBits
} = require('discord.js');
const db = require('../database');
const ent = require('../utils/entitlements');

const CHANNEL_ID = '1587164406041673930';
const PANEL_KEY = 'fare_premium_panel_sent_v1';
const TRIAL_KEY = 'fare_user_premium_trial_claimed_';
const TICKET_CONFIG_KEY = id => 'fare_ticket_config_' + id;
const TICKET_RECORD_KEY = id => 'fare_ticket_channel_' + id;
const OWNER_IDS = ent.OWNER_IDS;
const GREY = 0x2B2D31;
const GREEN = 0x57F287;

const makeEmbed = (title, description, color = GREY) =>
  new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setTimestamp();

function buildPanel() {
  const embed = makeEmbed('FARE PREMIUM', [
    'Unlock more from Fare with personal and server-wide upgrades.',
    '',
    '## USER PREMIUM — PERSONAL',
    '• No Prefix access — use commands without `,`.',
    '• +1 Bonus Giveaway Entry.',
    '• Premium Profile Badge.',
    '• Priority Support.',
    '',
    '**Pricing**',
    '• 1 Month — ₹99',
    '• 3 Months — ₹249',
    '• 6 Months — ₹449',
    '• Lifetime — ₹899',
    '',
    '## SERVER PREMIUM — ONE SERVER',
    '• Server Customization — `,customize`.',
    '• Enhanced Giveaways — active limit increases from **10 to 25**.',
    '• Premium Music System — unlock music commands.',
    '',
    '**Pricing**',
    '• 1 Month — ₹149',
    '• 3 Months — ₹399',
    '• 6 Months — ₹699',
    '• Lifetime — ₹1,499',
    '',
    '## NO PREFIX — PERSONAL',
    'Use Fare commands without typing the prefix. User Premium already includes No Prefix.',
    '',
    '**Pricing**',
    '• 1 Month — ₹39',
    '• 3 Months — ₹99',
    '• Lifetime — ₹249',
    '',
    '-# Server Premium is activated for one server and requires the server owner. User Premium and No Prefix are attached to your Discord account.'
  ].join('\n'));

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('fare_premium:trial').setLabel('Claim 7 Days Trial').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('fare_premium:purchase').setLabel('Purchase Premium').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('fare_premium:noprefix').setLabel('Purchase No-Prefix').setStyle(ButtonStyle.Secondary)
  );
  return { embeds: [embed], components: [row], allowedMentions: { parse: [] } };
}

function purchaseModal(kind) {
  const isNoPrefix = kind === 'noprefix';
  const modal = new ModalBuilder()
    .setCustomId(isNoPrefix ? 'fare_premium_order:noprefix' : 'fare_premium_order:premium')
    .setTitle(isNoPrefix ? 'Purchase No-Prefix' : 'Purchase Fare Premium');

  const type = new TextInputBuilder()
    .setCustomId('type')
    .setLabel('Premium type')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(30)
    .setPlaceholder(isNoPrefix ? 'No Prefix' : 'User Premium or Server Premium');
  const duration = new TextInputBuilder()
    .setCustomId('duration')
    .setLabel('Duration')
    .setStyle(TextInputStyle.Short)
    .setRequired(true)
    .setMaxLength(20)
    .setPlaceholder(isNoPrefix ? '1m / 3m / lifetime' : '1m / 3m / 6m / lifetime');
  const server = new TextInputBuilder()
    .setCustomId('server')
    .setLabel('Server ID (Server Premium only)')
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(20)
    .setPlaceholder('Leave blank for User Premium / No Prefix');
  const details = new TextInputBuilder()
    .setCustomId('details')
    .setLabel('Payment details / questions')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true)
    .setMaxLength(1000)
    .setPlaceholder('Tell us what you want and include any payment reference if already paid.');

  modal.addComponents(
    new ActionRowBuilder().addComponents(type),
    new ActionRowBuilder().addComponents(duration),
    new ActionRowBuilder().addComponents(server),
    new ActionRowBuilder().addComponents(details)
  );
  return modal;
}

async function openOrderTicket(interaction, order) {
  const guild = interaction.guild;
  if (!guild) return interaction.reply({ content: 'Open this from the Fare support server.', ephemeral: true });

  const existing = guild.channels.cache.find(ch =>
    ch.type === ChannelType.GuildText &&
    ch.topic?.includes('fare-premium-owner:' + interaction.user.id) &&
    ch.topic?.includes('ticket-status:open')
  );
  if (existing) return interaction.reply({ content: 'You already have an open Premium request: ' + existing, ephemeral: true });

  const cfg = (await db.get(TICKET_CONFIG_KEY(guild.id))) || {};
  let category = cfg.categoryId ? await guild.channels.fetch(cfg.categoryId).catch(() => null) : null;
  if (!category || category.type !== ChannelType.GuildCategory) {
    category = await guild.channels.create({ name: '〢 Premium Requests', type: ChannelType.GuildCategory });
    cfg.categoryId = category.id;
    await db.set(TICKET_CONFIG_KEY(guild.id), cfg);
  }

  const owner = guild.members.me || await guild.members.fetchMe();
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] },
    { id: owner.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
  ];
  if (cfg.supportRoleId && guild.roles.cache.has(cfg.supportRoleId)) {
    overwrites.push({ id: cfg.supportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
  }
  for (const id of OWNER_IDS) {
    if (id !== interaction.user.id && id !== owner.id) {
      overwrites.push({ id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] });
    }
  }

  const countKey = 'fare_premium_ticket_counter_' + guild.id;
  const number = (await db.get(countKey) || 0) + 1;
  await db.set(countKey, number);
  const safeName = interaction.user.username.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 14) || 'member';
  const channel = await guild.channels.create({
    name: 'premium-' + String(number).padStart(4, '0') + '-' + safeName,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: 'fare-premium-owner:' + interaction.user.id + ' | ticket-status:open',
    permissionOverwrites: overwrites
  });

  await db.set(TICKET_RECORD_KEY(channel.id), {
    ownerId: interaction.user.id,
    status: 'open',
    number,
    createdAt: Date.now(),
    kind: 'premium_purchase',
    order
  });

  const orderEmbed = makeEmbed('Premium Purchase Request', [
    '**Requested by:** ' + interaction.user.tag + ' (' + interaction.user.id + ')',
    '**Request type:** ' + order.type,
    '**Duration:** ' + order.duration,
    '**Server ID:** ' + (order.serverId || 'Not provided'),
    '',
    '**Payment details / questions**',
    order.details,
    '',
    '-# Fare owners will review the request and reply in this ticket. Do not share passwords, OTPs, or sensitive payment credentials.'
  ].join('\n'));

  const closeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('fare_ticket:close').setLabel('Close Ticket').setStyle(ButtonStyle.Secondary)
  );
  await channel.send({
    content: '<@' + interaction.user.id + '>',
    embeds: [orderEmbed],
    components: [closeRow],
    allowedMentions: { users: [interaction.user.id], parse: [] }
  });

  const ownerPing = OWNER_IDS.map(id => '<@' + id + '>').join(' ');
  await channel.send({
    embeds: [makeEmbed('Owner Review Required', ownerPing + '\nPlease review the request, verify payment if applicable, and handle the entitlement manually.')],
    allowedMentions: { users: OWNER_IDS, parse: [] }
  });
  return interaction.reply({ content: 'Your Premium request ticket is ready: ' + channel, ephemeral: true });
}

async function claimTrial(interaction) {
  const key = TRIAL_KEY + interaction.user.id;
  if (await db.get(key)) {
    return interaction.reply({ embeds: [makeEmbed('Trial already claimed', 'The 7-day User Premium trial is limited to one claim per Discord account.')], ephemeral: true });
  }

  const current = await db.get('premium_' + interaction.user.id);
  if (current === true || (current && typeof current === 'object' &&
      (current.expiresAt === null || Number(current.expiresAt) > Date.now()))) {
    return interaction.reply({ embeds: [makeEmbed('Premium already active', 'Your account already has active User Premium. The trial cannot be added.')], ephemeral: true });
  }

  const now = Date.now();
  const grant = { duration: '7d_trial', grantedAt: now, expiresAt: now + 7 * 24 * 60 * 60 * 1000 };
  await db.set(key, { claimedAt: now });
  await db.set('premium_' + interaction.user.id, grant);
  const expiry = Math.floor(grant.expiresAt / 1000);
  return interaction.reply({
    embeds: [makeEmbed('7-Day User Premium Activated', 'Your one-time User Premium trial is now active.\n\n**Expires:** <t:' + expiry + ':F> (<t:' + expiry + ':R>)\n\nYour trial includes No Prefix, +1 Bonus Giveaway Entry, Premium Profile Badge, and Priority Support.', GREEN)],
    ephemeral: true
  });
}

module.exports = client => {
  client.once('clientReady', async () => {
    try {
      if (await db.get(PANEL_KEY)) {
        console.log('[PREMIUM PANEL] Already sent; skipping.');
        return;
      }
      const channel = await client.channels.fetch(CHANNEL_ID);
      if (!channel?.isTextBased() || !channel.guild) throw new Error('Premium panel channel is unavailable or not text-based.');
      const sent = await channel.send(buildPanel());
      await db.set(PANEL_KEY, sent.id);
      console.log('[PREMIUM PANEL] Sent: ' + sent.id);
    } catch (error) {
      console.error('[PREMIUM PANEL] Failed to send:', error?.stack || error);
    }
  });

  client.on('interactionCreate', async interaction => {
    try {
      if (interaction.isButton() && interaction.customId === 'fare_premium:trial') return claimTrial(interaction);
      if (interaction.isButton() && interaction.customId === 'fare_premium:purchase') return interaction.showModal(purchaseModal('premium'));
      if (interaction.isButton() && interaction.customId === 'fare_premium:noprefix') return interaction.showModal(purchaseModal('noprefix'));

      if (interaction.isModalSubmit() && interaction.customId.startsWith('fare_premium_order:')) {
        const kind = interaction.customId.split(':')[1];
        const type = interaction.fields.getTextInputValue('type').trim();
        const duration = interaction.fields.getTextInputValue('duration').trim().toLowerCase();
        const serverId = interaction.fields.getTextInputValue('server').trim();
        const details = interaction.fields.getTextInputValue('details').trim();
        const noPrefix = kind === 'noprefix';
        const validDurations = noPrefix ? ['1m', '3m', 'lifetime'] : ['1m', '3m', '6m', 'lifetime'];
        const normalizedType = noPrefix ? 'No Prefix' : type.toLowerCase().replace(/\s+/g, ' ');
        const validType = noPrefix
          ? ['no prefix', 'noprefix'].includes(normalizedType)
          : ['user premium', 'server premium'].includes(normalizedType);
        if (!validType || !validDurations.includes(duration)) {
          return interaction.reply({ embeds: [makeEmbed('Invalid request', 'Choose a valid premium type and duration.\n\nUser Premium / Server Premium: 1m, 3m, 6m, lifetime.\nNo Prefix: 1m, 3m, lifetime.', 0xED4245)], ephemeral: true });
        }
        if (!noPrefix && normalizedType === 'server premium' && !/^\d{17,20}$/.test(serverId)) {
          return interaction.reply({ embeds: [makeEmbed('Server ID required', 'For Server Premium, enter the ID of the server you own. The Fare team will verify ownership before activation.', 0xED4245)], ephemeral: true });
        }
        if ((!noPrefix && normalizedType === 'user premium') || noPrefix) {
          if (serverId) return interaction.reply({ embeds: [makeEmbed('Remove server ID', 'A server ID is only needed for Server Premium.')], ephemeral: true });
        }
        return openOrderTicket(interaction, {
          type: noPrefix ? 'No Prefix' : (normalizedType === 'server premium' ? 'Server Premium' : 'User Premium'),
          duration,
          serverId: serverId || null,
          details
        });
      }
    } catch (error) {
      console.error('[PREMIUM PANEL INTERACTION]', error);
      const payload = { embeds: [makeEmbed('Something went wrong', 'The request could not be completed. Please try again or contact support.', 0xED4245)], ephemeral: true };
      if (interaction.deferred || interaction.replied) return interaction.followUp(payload).catch(() => {});
      return interaction.reply(payload).catch(() => {});
    }
  });
};
