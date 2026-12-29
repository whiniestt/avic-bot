const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MessageFlags
} = require('discord.js');
const db = require('../database');

const RULES_CHANNEL_ID = '1575057575194533999';
const OWNER_ID = '1530872106399567941';
const SENT_KEY = 'fare_support_rules_message_sent_v2';
const GREY = 0x2B2D31;

const text = content => new TextDisplayBuilder().setContent(content);
const divider = () => new SeparatorBuilder()
  .setDivider(true)
  .setSpacing(SeparatorSpacingSize.Small);

function createRulesPayload() {
  const container = new ContainerBuilder()
    .setAccentColor(GREY)
    .addTextDisplayComponents(text('## Rules & Guidelines'))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(
      '• **Be Respectful** — Treat everyone with kindness and professionalism. Don’t start unnecessary arguments with anyone in the server, whether staff or a regular member.'
    ))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(
      '• **Keep Discussions Relevant** — Always use the correct channel for your queries or conversations. Use every channel for its intended purpose.'
    ))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(
      '• **No Spam or Excessive Pings** — Avoid flooding chats or abusing mentions. Don’t spam members or staff unnecessarily. NSFW content and advertisements are prohibited. Violations may result in a permanent ban from Fare and the server.'
    ))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(
      '• **Staff Decisions** — Management Team decisions regarding tickets and moderation are final. If you believe a decision is unfair, contact <@' + OWNER_ID + '>.'
    ))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text(
      '• **No Malicious Content** — Sharing malware, token loggers, phishing links, backdoors, or harmful code is strictly prohibited. The **Management Team** will take action against violations.'
    ))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(text('-# fare_support_rules_message_v2'));

  return {
    flags: MessageFlags.IsComponentsV2,
    components: [container],
    allowedMentions: { users: [OWNER_ID], parse: [] }
  };
}

module.exports = client => {
  client.once('clientReady', async () => {
    try {
      if (await db.get(SENT_KEY)) {
        console.log('[SUPPORT RULES] Already sent; skipping.');
        return;
      }

      const channel = await client.channels.fetch(RULES_CHANNEL_ID);
      if (!channel?.isTextBased() || !channel.messages) {
        throw new Error('Rules channel is unavailable or not text-based.');
      }

      const sent = await channel.send(createRulesPayload());
      await db.set(SENT_KEY, sent.id);
      console.log('[SUPPORT RULES] Rules message sent: ' + sent.id);
    } catch (error) {
      console.error('[SUPPORT RULES] Failed to send rules:', error?.stack || error);
    }
  });
};
