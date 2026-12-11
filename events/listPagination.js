const { handleListPagination } = require("../utils/listCommands");

module.exports = (client) => {
    client.on("interactionCreate", (interaction) => {
        if (!interaction.isButton() || !interaction.customId.startsWith("fare_list:")) return;
        handleListPagination(interaction);
    });
};
