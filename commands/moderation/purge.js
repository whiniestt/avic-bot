const cooldown = new Map();

module.exports = {
  name: "purge",
  aliases: ["purgebots", "pb"],
  async execute(message, args = []) {
    if (!message.member.permissions.has("ManageMessages")) {
      return message.reply("❌ You don't have permission to purge messages!");
    }

    const now = Date.now();
    const lastUsed = cooldown.get(message.author.id);
    if (lastUsed && now - lastUsed < 10000) {
      return message.reply("⏳ Wait 10 seconds before using purge again!");
    }
    cooldown.set(message.author.id, now);

    const commandWord = message.content.trim().split(/\\s+/)[0]
      .replace(/^[^a-zA-Z0-9]+/, "")
      .toLowerCase();
    const isBotMode =
      ["purgebots", "pb"].includes(commandWord) ||
      ["bots", "bot", "pb"].includes((args[0] || "").toLowerCase());

    const limit = (n) => {
      if (!n || Number.isNaN(n)) return 10;
      return Math.min(Math.max(n, 1), 100);
    };

    const sendSummary = async (deletedMessages) => {
      const counts = new Map();

      for (const msg of deletedMessages.values()) {
        if (msg.id === message.id) continue;
        const current = counts.get(msg.author.id) || {
          count: 0,
          username: msg.author.username,
          isBot: msg.author.bot
        };
        current.count += 1;
        counts.set(msg.author.id, current);
      }

      const total = [...counts.values()].reduce((sum, item) => sum + item.count, 0);
      const summaryLines = [
        `<a:Animated_Tick:1514714209085292564> | **${total}** message${total === 1 ? "" : "s"} ${total === 1 ? "was" : "were"} removed.`
      ];

      for (const [userId, data] of counts) {
        const icon = data.isBot
          ? "<:bot1:1514699532686852227>"
          : "<:member1:1514699741282304061>";
        // Keep the mention visible, but suppress all notifications.
        summaryLines.push(`${icon} **<@${userId}> :** \`${data.count}\``);
      }

      const summary = await message.channel.send({
        content: summaryLines.join("\\n"),
        allowedMentions: { parse: [], users: [], roles: [], repliedUser: false }
      });

      setTimeout(() => {
        summary.delete().catch(() => {});
      }, 5000);

      return summary;
    };

    if (isBotMode) {
      const amountArg = ["bots", "bot", "pb"].includes((args[0] || "").toLowerCase())
        ? args[1]
        : args[0];
      const amount = limit(parseInt(amountArg, 10));
      const messages = await message.channel.messages.fetch({ limit: 100 });
      const botMessages = messages
        .filter(m => m.author.bot && m.id !== message.id)
        .first(amount);
      const deleted = await message.channel.bulkDelete(botMessages, true);
      return sendSummary(deleted);
    }

    const targetUser = message.mentions.users.first();
    if (targetUser) {
      const amount = limit(parseInt(args[1], 10));
      const messages = await message.channel.messages.fetch({ limit: 100 });
      const userMessages = messages
        .filter(m => m.author.id === targetUser.id && m.id !== message.id)
        .first(amount);
      const deleted = await message.channel.bulkDelete(userMessages, true);
      return sendSummary(deleted);
    }

    const requested = parseInt(args[0], 10);
    if (!Number.isInteger(requested) || requested < 1) {
      return message.reply("❌ Use: `,purge <number>`, `,purge @user <number>`, `,purge bots <number>`, or `,pb <number>`");
    }

    const amount = limit(requested);
    const messages = await message.channel.messages.fetch({ limit: Math.min(amount + 1, 100) });
    const selected = messages.first(amount + 1);
    const deleted = await message.channel.bulkDelete(selected, true);
    return sendSummary(deleted);
  }
};
