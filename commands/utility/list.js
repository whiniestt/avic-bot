const { executeListCommand } = require("../../utils/listCommands");

module.exports = {
    name: "list",
    aliases: [],

    async execute(message, args) {
        const subcommand = args.shift()?.toLowerCase();
        return executeListCommand({
            guild: message.guild,
            user: message.author,
            member: message.member,
            reply: (payload) => message.reply(payload)
        }, subcommand, {
            prefixMessage: message,
            prefixArgs: args
        });
    }
};
