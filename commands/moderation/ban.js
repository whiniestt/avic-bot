const { PermissionsBitField, EmbedBuilder } = require('discord.js');

async function resolveTarget(message, args, client) {
  const input = String(args[0] || '').trim();
  if (!input) return null;

  const mention = input.match(/^<@!?(\\d+)>$/);
  const id = mention?.[1] || (/^\\d{15,22}$/.test(input) ? input : null);

  if (id) {
    const member = await message.guild.members.fetch(id).catch(() => null);
    const user = member?.user || await client.users.fetch(id).catch(() => null);
    return user ? { id, user, member } : null;
  }

  // Username lookup only works for users who are currently in the server.
  const query = input.replace(/^@/, '').toLowerCase();
  const matches = await message.guild.members.fetch({ query, limit: 10 }).catch(() => null);
  if (!matches) return null;

  const exact = matches.filter(member =>
    [member.user.username, member.user.globalName, member.displayName]
      .filter(Boolean)
      .some(name => name.toLowerCase() === query)
  );

  if (exact.size !== 1) return null;
  const member = exact.first();
  return { id: member.id, user: member.user, member };
}

function errorEmbed(text) {
  return new EmbedBuilder()
    .setColor('#ED4245')
    .setDescription(`<:WarningIcon:1514708751385497721> ${text}`);
}

module.exports = {
  name: 'ban',
  async execute(message, args, client) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.BanMembers)) {
      return message.reply({ embeds: [errorEmbed("You don't have permission to ban members.")] });
    }

    const target = await resolveTarget(message, args, client);
    if (!target) {
      return message.reply({ embeds: [errorEmbed('Provide a valid member mention or user ID (users who left the server can only be targeted by ID), exact username, or Usage: `,ban @user [reason]`.')] });
    }

    // Discord role hierarchy applies only while the target is still a server member.
    if (target.member && !target.member.bannable) {
      return message.reply({ embeds: [errorEmbed("I can't ban this user (role too high or missing permissions).")] });
    }

    const reason = args.slice(1).join(' ') || 'No reason provided';

    const dmEmbed = new EmbedBuilder()
      .setColor('#ED4245')
      .setTitle('<:WarningIcon:1514708751385497721> You have been banned')
      .setDescription(
        `<:arrow:1514699753462566953> **Server** • ${message.guild.name}\\n` +
        `<:info:1514699288674828310> **Reason** • ${reason}`
      );

    try {
      await target.user.send({ embeds: [dmEmbed] });
    } catch (err) {
      // DMs closed or unavailable — continue with the ban.
    }

    try {
      await message.guild.members.ban(target.id, { reason });
    } catch (err) {
      return message.reply({ embeds: [errorEmbed(`I couldn't ban this user. ${err.message || 'Check my permissions and try again.'}`)] });
    }

    const embed = new EmbedBuilder()
      .setColor('#ED4245')
      .setTitle('<:WarningIcon:1514708751385497721> Member Banned')
      .setThumbnail(target.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `<:arrow:1514699753462566953> **User** • ${target.user.tag}\\n` +
        `<:info:1514699288674828310> **Reason** • ${reason}\\n` +
        `<:arrow:1514699753462566953> **Moderator** • ${message.author.tag}`
      );

    return message.reply({ embeds: [embed] });
  },
};
