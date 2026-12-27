const {
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle
} = require("discord.js");

module.exports = {
    name: "profileedit",
    aliases: ["profile edit", "editprofile"],

    async execute(message) {

        const embed = new EmbedBuilder()
            .setColor("#1E3049")
            .setTitle("Profile Editor")
            .setDescription(
`Choose what you'd like to edit:

<:member2:1514699734038876343> **About** — bio, birthday, pronouns, theme colour, banner

<:link:1514699706788221120> **Socials** — Instagram, YouTube, Twitter/X, Twitch, website`
            );

        const row = new ActionRowBuilder().addComponents(

            new ButtonBuilder()
                .setCustomId(`about_edit:${message.author.id}`)
                .setLabel("About")
                .setEmoji("<:member2:1514699734038876343>")
                .setStyle(ButtonStyle.Secondary),

            new ButtonBuilder()
                .setCustomId(`social_edit:${message.author.id}`)
                .setLabel("Socials")
                .setEmoji("<:link:1514699706788221120>")
                .setStyle(ButtonStyle.Secondary)

        );

        const msg = await message.reply({
            embeds: [embed],
            components: [row]
        });

        const collector = msg.createMessageComponentCollector({ time: 300000 });

        collector.on("collect", async interaction => {
            if (interaction.user.id !== message.author.id) {
                return interaction.reply({
                    content: "This menu isn't yours.",
                    ephemeral: true
                });
            }
        });

        collector.on("end", async () => {
            try {
                const disabledRow = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId(`about_edit:${message.author.id}`)
                        .setLabel("About")
                        .setEmoji("<:member2:1514699734038876343>")
                        .setStyle(ButtonStyle.Secondary)
                        .setDisabled(true),
                    new ButtonBuilder()
                        .setCustomId(`social_edit:${message.author.id}`)
                        .setLabel("Socials")
                        .setEmoji("<:link:1514699706788221120>")
                        .setStyle(ButtonStyle.Secondary)
                        .setDisabled(true)
                );
                await msg.edit({ components: [disabledRow] });
            } catch {}
        });

    }

};
