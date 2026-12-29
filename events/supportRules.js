const {
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  MessageFlags
} = require('discord.js');
const db = require('../database');

const RULES_CHANNEL_ID = '1575057575194533999';
const COMMANDS_CHANNEL_ID = '1575057575194533999';
const OWNER_ID = '1530872106399567941';
const SENT_KEY = 'fare_support_rules_message_sent_v3';
const GREY = 0x2B2D31;

const text = content => new TextDisplayBuilder().setContent(content);
const divider = () => new SeparatorBuilder()
  .setDivider(true)
  .setSpacing(SeparatorSpacingSize.Small);

const card = content => new ContainerBuilder()
  .setAccentColor(GREY)
  .addTextDisplayComponents(text(content));

function createRulesPayload(commandsUrl) {
  const components = [
    card('## Rules & Guidelines'),
    divider(),
    card('• **Be Respectful** — Treat everyone with kindness and professionalism. Don’t do any unnecessary arguments with anyone in the server, whether it’s staff or a regular member.'),
    divider(),
    card('• **Keep Discussions Relevant** — Always try to use the correct channel in which you need to solve queries or want to text with someone. Use every channel for their own purpose.'),
    divider(),
    card('• **No Spam or Excessive Pings** — Avoid flooding chats or abusing mentions. Don’t spam any member or staff unnecessarily and avoid spam such as NSFW content and advertisements. Violations may result in a permanent ban from Fare and the server.'),
    divider(),
    card('• **Staff Decisions** — Staff decisions regarding tickets or any other rule violations are final. If you believe a decision by the team is unfair, contact <@' + OWNER_ID + '>.'),
    divider(),
    card('• **No Malicious Content** — Sharing malware, token loggers, phishing links, backdoors, or harmful code is strictly prohibited. The **Management Team** will take action against violations.'),
    divider()
  ];

  const footer = new ContainerBuilder()
    .setAccentColor(GREY)
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('➜')
          .setStyle(ButtonStyle.Link)
          .setURL(commandsUrl)
      )
    )
    .addTextDisplayComponents(text('Done reading? Check out # commands.'));

  components.push(footer);

  return {
    flags: MessageFlags.IsComponentsV2,
    components,
    allowedMentions: { parse: [] }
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
      if (!channel?.isTextBased() || !channel.guild) {
        throw new Error('Rules channel is unavailable or not text-based.');
      }

      const commandsChannel = await client.channels.fetch(COMMANDS_CHANNEL_ID);
      if (!commandsChannel || commandsChannel.guildId !== channel.guild.id || !commandsChannel.isTextBased()) {
        throw new Error('The configured commands channel ID is invalid or is not a text channel in the support server.');
      }

      const commandsUrl = 'https://discord.com/channels/' +
        channel.guild.id + '/' + commandsChannel.id;

      const sent = await channel.send(createRulesPayload(commandsUrl));
      await db.set(SENT_KEY, sent.id);
      console.log('[SUPPORT RULES] Rules message sent: ' + sent.id);
    } catch (error) {
      console.error('[SUPPORT RULES] Failed to send rules:', error?.stack || error);
    }
  });
};
