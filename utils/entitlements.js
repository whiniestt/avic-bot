const db = require('../database');

const OWNER_ID = '1530872106399567941';
const OWNER_IDS = Object.freeze([OWNER_ID, '1306606920836055043']);

function isBotOwner(userId) {
  return OWNER_IDS.includes(String(userId));
}

const PREMIUM_MONTHS = Object.freeze({
  '1m': 1,
  '3m': 3,
  '6m': 6
});
const NO_PREFIX_MONTHS = Object.freeze({
  '1m': 1,
  '3m': 3
});
const PREMIUM_DURATIONS = Object.freeze([
  ...Object.keys(PREMIUM_MONTHS),
  'lifetime'
]);
const NO_PREFIX_DURATIONS = Object.freeze([
  ...Object.keys(NO_PREFIX_MONTHS),
  'lifetime'
]);
const DURATION_LABELS = Object.freeze({
  '1m': '1 month',
  '3m': '3 months',
  '6m': '6 months',
  lifetime: 'lifetime'
});

function addCalendarMonths(timestamp, months) {
  const current = new Date(timestamp);
  const targetMonth = new Date(Date.UTC(
    current.getUTCFullYear(),
    current.getUTCMonth() + months,
    1
  ));
  const year = targetMonth.getUTCFullYear();
  const month = targetMonth.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(current.getUTCDate(), lastDay);

  return Date.UTC(
    year,
    month,
    day,
    current.getUTCHours(),
    current.getUTCMinutes(),
    current.getUTCSeconds(),
    current.getUTCMilliseconds()
  );
}

function expirationFor(duration, monthOptions) {
  if (duration === 'lifetime') return null;
  const months = monthOptions[duration];
  if (!months) return undefined;
  return addCalendarMonths(Date.now(), months);
}

function buildGrant(duration, monthOptions) {
  const expiresAt = expirationFor(duration, monthOptions);
  if (expiresAt === undefined) return null;

  return {
    duration,
    grantedAt: Date.now(),
    expiresAt
  };
}

async function hasActiveGrant(key) {
  const stored = await db.get(key);

  // Keep legacy `noprefix add @user` boolean grants permanent.
  if (stored === true) return true;
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return false;
  if (!Object.prototype.hasOwnProperty.call(stored, 'expiresAt')) return false;
  if (stored.expiresAt === null) return true;

  const expiresAt = Number(stored.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    // Keep expired Server Premium records until the expiry notifier has sent its DM.
    if (!key.startsWith("serverpremium_")) await db.delete(key);
    return false;
  }

  return true;
}

async function activatePremium(userId, duration) {
  const grant = buildGrant(duration, PREMIUM_MONTHS);
  if (!grant) return null;
  await db.set(`premium_${userId}`, grant);
  return grant;
}

async function activateNoPrefix(userId, duration) {
  const grant = buildGrant(duration, NO_PREFIX_MONTHS);
  if (!grant) return null;
  await db.set(`noprefix_${userId}`, grant);
  return grant;
}

async function activateServerPremium(guildId, ownerId, duration) {
  const key = `serverpremium_${guildId}`;
  const existing = await db.get(key);
  const grant = buildGrant(duration, PREMIUM_MONTHS);
  if (!grant) return null;

  if (existing && typeof existing === "object" && existing.expiresAt === null) {
    return existing;
  }
  if (existing && typeof existing === "object" &&
      Number.isFinite(Number(existing.expiresAt)) &&
      Number(existing.expiresAt) > Date.now() &&
      grant.expiresAt !== null) {
    const months = PREMIUM_MONTHS[duration];
    grant.expiresAt = addCalendarMonths(Number(existing.expiresAt), months);
    grant.grantedAt = existing.grantedAt || grant.grantedAt;
  }

  const record = {
    ...grant,
    guildId: String(guildId),
    activatedBy: String(ownerId)
  };
  await db.set(key, record);
  return record;
}

async function hasServerPremium(guildId) {
  return hasActiveGrant(`serverpremium_${guildId}`);
}

async function hasServerPremiumBadge(userId, client) {
  if (!client?.guilds?.cache) return false;
  for (const guild of client.guilds.cache.values()) {
    if (String(guild.ownerId) !== String(userId)) continue;
    if (await hasServerPremium(guild.id)) return true;
  }
  return false;
}

async function hasPremium(userId) {
  if (isBotOwner(userId)) return true;
  return hasActiveGrant(`premium_${userId}`);
}

async function hasStandaloneNoPrefix(userId) {
  if (isBotOwner(userId)) return true;
  return hasActiveGrant(`noprefix_${userId}`);
}

async function hasNoPrefix(userId) {
  if (isBotOwner(userId)) return true;
  if (await hasStandaloneNoPrefix(userId)) return true;
  return hasPremium(userId);
}

function formatDuration(duration) {
  return DURATION_LABELS[duration] || duration;
}

function formatExpiration(expiresAt) {
  if (expiresAt === null) return 'Lifetime access; it will not expire.';
  const timestamp = Math.floor(expiresAt / 1000);
  return `Expires <t:${timestamp}:F> (<t:${timestamp}:R>).`;
}

module.exports = {
  OWNER_ID,
  OWNER_IDS,
  isBotOwner,
  PREMIUM_DURATIONS,
  NO_PREFIX_DURATIONS,
  activatePremium,
  activateNoPrefix,
  activateServerPremium,
  hasServerPremium,
  hasServerPremiumBadge,
  hasPremium,
  hasNoPrefix,
  hasStandaloneNoPrefix,
  formatDuration,
  formatExpiration
};
