const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  MessageFlags
} = require('discord.js');
const db = require('../database');

const LEGAL_CHANNEL_ID = '1587164406788133038';
const SENT_KEY = 'fare_support_legal_message_sent_v1';
const GREY = 0x2B2D31;

const text = content => new TextDisplayBuilder().setContent(content);
const divider = () => new SeparatorBuilder()
  .setDivider(true)
  .setSpacing(SeparatorSpacingSize.Small);

const card = content => new ContainerBuilder()
  .setAccentColor(GREY)
  .addTextDisplayComponents(text(content));

function createLegalPayload() {
  return {
    flags: MessageFlags.IsComponentsV2,
    components: [
      card('## Fare — Legal Documents'),
      divider(),
      card('Please review our **official policies** to understand the terms of using Fare and how your data is handled.'),
      divider(),
      card('## LEGAL DOCUMENTS'),
      divider(),
      card('• [Privacy Policy](https://farelol.vercel.app/privacy.html)\n• [Terms of Service](https://farelol.vercel.app/terms.html)'),
      divider(),
      card('## IMPORTANT LINKS'),
      divider(),
      card('[Website](https://farelol.vercel.app/)  •  [Support Server](https://discord.gg/rgvaneUnDe)'),
      divider(),
      card('© 2026 FARE. All rights reserved.\n\nFor help or data-related requests, contact us through the [Support Server](https://discord.gg/rgvaneUnDe).')
    ],
    allowedMentions: { parse: [] }
  };
}

module.exports = client => {
  client.once('clientReady', async () => {
    try {
      if (await db.get(SENT_KEY)) {
        console.log('[SUPPORT LEGAL] Already sent; skipping.');
        return;
      }

      const channel = await client.channels.fetch(LEGAL_CHANNEL_ID);
      if (!channel?.isTextBased() || !channel.guild) {
        throw new Error('Legal channel is unavailable or not text-based.');
      }

      const sent = await channel.send(createLegalPayload());
      await db.set(SENT_KEY, sent.id);
      console.log('[SUPPORT LEGAL] Legal message sent: ' + sent.id);
    } catch (error) {
      console.error('[SUPPORT LEGAL] Failed to send legal message:', error?.stack || error);
    }
  });
};
