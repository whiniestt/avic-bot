const { PermissionsBitField, EmbedBuilder } = require('discord.js');

async function resolveTarget(message, args) {
  // A reply to a message can be used as the target when no target argument is given.
  if (!args.length && message.reference?.messageId) {
    const replied = await message.fetchReference().catch(() => null);
    if (replied?.member) return replied.member;
    if (replied?.author?.id) {
      return message.guild.members.fetch(replied.author.id).catch(() => null);
    }
  }

  const input = String(args[0] || '').trim();
  if (!input) return null;

  const mention = input.match(/^<@!?(\d+)>$/);
  const id = mention?.[1] || ( /^\d{15,22}$/.test(input) ? input : null );
  if (id) return message.guild.members.fetch(id).catch(() => null);

  // Resolve an exact username, global display name, or server nickname.
  const query = input.replace(/^@/, '').toLowerCase();
  const matches = await message.guild.members.fetch({ query, limit: 10 }).catch(() => null);
  if (!matches) return null;

  const exact = matches.filter(member =>
    [member.user.username, member.user.globalName, member.displayName]
      .filter(Boolean)
      .some(name => name.toLowerCase() === query)
  );
  return exact.size === 1 ? exact.first() : null;
}

function errorEmbed(text) {
  return new EmbedBuilder()
    .setColor('#FAA61A')
    .setDescription(`<:WarningIcon:1514708751385497721> ${text}`);
}

module.exports = {
  name: 'kick',
  async execute(message, args, client) {
    if (!message.member.permissions.has(PermissionsBitField.Flags.KickMembers)) {
      return message.reply({ embeds: [errorEmbed("You don't have permission to kick members.")] });
    }

    const target = await resolveTarget(message, args);
    if (!target) {
      return message.reply({ embeds: [errorEmbed('Provide a valid member mention, user ID, exact username, or reply to their message. Usage: `,kick @user [reason]`.')] });
    }

    if (!target.kickable) {
      return message.reply({ embeds: [errorEmbed("I can't kick this user (role too high or missing permissions).")] });
    }

    const reasonArgs = !args[0] && message.reference?.messageId ? args : args.slice(1);
    const reason = reasonArgs.join(' ') || 'No reason provided';

    const dmEmbed = new EmbedBuilder()
      .setColor('#FAA61A')
      .setTitle('<:WarningIcon:1514708751385497721> You have been kicked')
      .setDescription(
        `<:arrow:1514699753462566953> **Server** • ${message.guild.name}\n` +
        `<:info:1514699288674828310> **Reason** • ${reason}\n\n` +
        `You are free to rejoin the server.`
      );

    try {
      await target.send({ embeds: [dmEmbed] });
    } catch (err) {
      // DMs closed — continue anyway
    }

    await target.kick(reason);

    const embed = new EmbedBuilder()
      .setColor('#FAA61A')
      .setTitle('<:WarningIcon:1514708751385497721> Member Kicked')
      .setThumbnail(target.user.displayAvatarURL({ dynamic: true }))
      .setDescription(
        `<:arrow:1514699753462566953> **User** • ${target.user.tag}\n` +
        `<:info:1514699288674828310> **Reason** • ${reason}\n` +
        `<:arrow:1514699753462566953> **Moderator** • ${message.author.tag}`
      );

    message.reply({ embeds: [embed] });
  },
};
