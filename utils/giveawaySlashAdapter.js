const { MessageFlags } = require("discord.js");
const { componentsV2Payload } = require("./giveaway");

const giveawayCommands = new Map([
    ["gcreate", require("../commands/giveaway/gcreate")],
    ["gcancel", require("../commands/giveaway/gcancel")],
    ["gend", require("../commands/giveaway/gend")],
    ["glist", require("../commands/giveaway/glist")],
    ["gpause", require("../commands/giveaway/gpause")],
    ["greroll", require("../commands/giveaway/greroll")],
    ["gresume", require("../commands/giveaway/gresume")]
]);

async function executeGiveawaySlash(commandName, interaction, args = []) {
    if (!interaction.guild || !interaction.channel) {
        return interaction.reply({
            ...componentsV2Payload("Giveaway commands can only be used in a server."),
            flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral
        });
    }

    const command = giveawayCommands.get(commandName);
    if (!command) throw new Error(`Unknown giveaway command: ${commandName}`);

    let createdMessage = null;
    let commandReplied = false;

    const ephemeralCommands = new Set(["gcreate", "gcancel", "gend", "gpause"]);
    const responseFlags = MessageFlags.IsComponentsV2 |
        (ephemeralCommands.has(commandName) ? MessageFlags.Ephemeral : 0);
    await interaction.deferReply({ flags: responseFlags });

    const message = {
        client: interaction.client,
        guild: interaction.guild,
        member: {
            permissions: {
                has: (permission) => Boolean(interaction.memberPermissions?.has(permission))
            }
        },
        author: interaction.user,
        channel: {
            id: interaction.channelId,
            send: async (...payload) => {
                const sent = await interaction.channel.send(...payload);
                if (commandName === "gcreate") createdMessage = sent;
                return sent;
            }
        },
        reply: async (payload) => {
            commandReplied = true;
            return interaction.editReply(payload);
        }
    };

    try {
        await command.execute(message, args);

        if (commandName === "gcreate" && createdMessage && !commandReplied) {
            const url = `https://discord.com/channels/${interaction.guildId}/${interaction.channelId}/${createdMessage.id}`;
            await interaction.editReply(componentsV2Payload(
                `-# ⋆ giveaway\n## created\n[open the giveaway](${url})`
            ));
        }
    } catch (error) {
        console.error(`GIVEAWAY SLASH COMMAND ERROR (${commandName}):`, error?.message || error);
        const failure = componentsV2Payload("Something went wrong while running that giveaway command.");
        if (interaction.deferred || interaction.replied) {
            await interaction.editReply(failure).catch(() => {});
        } else {
            await interaction.reply(failure).catch(() => {});
        }
    }
}

module.exports = { executeGiveawaySlash };
