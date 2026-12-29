const {
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags
} = require('discord.js');

const RULES_CHANNEL_ID = '1575057575194533999';
const OWNER_MENTION = '<@1530872106399567941>';
const RULES_MARKER = 'fare_support_rules_v1';

function ruleCard(text) {
  return new ContainerBuilder()
    .setAccentColor(0x3D4752)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(text)
    );
}

module.exports = client => {
  client.once('clientReady', async () => {
    try {
      const channel = await client.channels.fetch(RULES_CHANNEL_ID);
      if (!channel?.isTextBased() || !channel.messages) {
        console.warn('[SUPPORT RULES] Target channel is unavailable or not text-based.');
        return;
      }

      const recentMessages = await channel.messages.fetch({ limit: 100 });
      const alreadySent = recentMessages.some(message =>
        message.author.id === client.user.id &&
        message.content.includes(RULES_MARKER)
      );

      if (alreadySent) {
        console.log('[SUPPORT RULES] Rules message already exists; skipping.');
        return;
      }

      const components = [
        ruleCard('## Rules & Guidelines'),
        ruleCard('• **Be Respectful** — Treat everyone with kindness and professionalism. Don’t do any unnecessary arguments with anyone in the server, whether it’s staff or a regular member.'),
        ruleCard('• **Keep Discussions Relevant** — Always use the correct channel for your queries or conversations. Use every channel for its intended purpose.'),
        ruleCard('• **No Spam or Excessive Pings** — Avoid flooding chats or abusing mentions. Don’t spam members or staff unnecessarily. NSFW content and advertisements are prohibited. Violations may result in a permanent ban from Fare and the server.'),
        ruleCard('• **Staff Decisions** — Management Team decisions regarding tickets and moderation are final. If you believe a decision is unfair, contact ' + OWNER_MENTION + '.'),
        ruleCard('• **No Malicious Content** — Sharing malware, token loggers, phishing links, backdoors, or harmful code is strictly prohibited. The **Management Team** will take action against violations.'),
        ruleCard('**Done reading?** Check out <#1587164408398749836> for support.')
      ];

      await channel.send({
        content: RULES_MARKER + '\n' + OWNER_MENTION,
        components,
        flags: MessageFlags.IsComponentsV2,
        allowedMentions: { users: ['1530872106399567941'] }
      });

      console.log('[SUPPORT RULES] Rules message sent.');
    } catch (error) {
      console.error('[SUPPORT RULES] Failed to send rules:', error?.message || error);
    }
  });
};
