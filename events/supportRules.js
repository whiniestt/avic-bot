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
        ruleCard('• **Be Respectful** — Treat everyone with kindness and professionalism. Don’t do any unnecessary arguments with anyone in the server, whether it’s staff or a normal member.'),
        ruleCard('• **Keep Discussions Relevant** — Always try to use the correct channel in which you need to solve queries or want to text with someone. Use every channel for their own purpose.'),
        ruleCard('• **No Spam or Excessive Pings** — Avoid flooding chats or abusing mentions. Don’t spam any member or staff unnecessarily, and avoid spam such as NSFW content or advertisements. Violations may result in a permanent ban from the bot and the server.'),
        ruleCard('• **Staff Decisions** — Staff decisions regarding tickets or other rule violations are final. If you believe a decision by the team is unfair, contact ' + OWNER_MENTION + '.'),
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
