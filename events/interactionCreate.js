const { QuickDB } = require("quick.db");
const db = require(process.cwd() + "/database");
const { EmbedBuilder } = require("discord.js");
const {
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle,
    ActionRowBuilder,
    MessageFlags,
    PermissionFlagsBits
} = require("discord.js");

const profileDB = require("../database/profile");
const {
    publicGiveawayPayload,
    privatePayload,
    entrantsPayload,
    managePayload,
    uniqueEntrantIds,
    getEntryBonuses,
    finishGiveaway,
    updateGiveawayMessage
} = require("../utils/giveaway");

function canManageGiveaway(interaction, giveaway) {
    return interaction.user.id === giveaway.hostId ||
        interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
}

module.exports = (client) => {

    client.on("interactionCreate", async (interaction) => {

        // =========================
        // PROFILE EDIT BUTTONS
        // =========================

        if (interaction.isButton()) {

            // =========================
// FARE DM OFF BUTTON
// =========================

if (interaction.customId === "dm_off") {

    await db.set(`dmupdates.${interaction.user.id}`, false);

    return interaction.reply({
        content: "🔕 Fare DMs have been disabled.",
        ephemeral: true
    });
}
            
            if (interaction.customId === "giveaway_enter" || interaction.customId === "giveaway_join") {
                await interaction.deferReply({ flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
                const messageId = interaction.message.id;
                const key = `giveaway_${messageId}`;
                const giveaway = await db.get(key);

                if (!giveaway) return interaction.editReply(privatePayload("This giveaway could not be found."));
                if (interaction.user.id === giveaway.hostId) {
                    return interaction.editReply(privatePayload("you're hosting this one, so you can't enter"));
                }
                if (giveaway.ended || giveaway.cancelled) {
                    return interaction.editReply(privatePayload("This giveaway has already ended."));
                }
                if (giveaway.paused) {
                    return interaction.editReply(privatePayload("This giveaway is paused right now."));
                }

                giveaway.entries = uniqueEntrantIds(giveaway);
                if (giveaway.entries.includes(interaction.user.id)) {
                    return interaction.editReply(privatePayload("you're already entered — good luck"));
                }

                const bonuses = await getEntryBonuses(client, interaction.user.id);
                giveaway.entries.push(interaction.user.id);
                giveaway.entryBonuses = giveaway.entryBonuses || {};
                giveaway.entryBonuses[interaction.user.id] = bonuses;
                await db.set(key, giveaway);
                await interaction.message.edit(publicGiveawayPayload(giveaway)).catch((error) => {
                    console.warn("GIVEAWAY ENTRY MESSAGE UPDATE ERROR:", error?.message || String(error));
                });

                const bonusCount = Number(bonuses.premium) + Number(bonuses.support);
                const confirmation = bonusCount
                    ? `you're entered — you got ${bonusCount} bonus entr${bonusCount === 1 ? "y" : "ies"}. good luck!`
                    : "you're entered — good luck!";
                return interaction.editReply(privatePayload(confirmation));
            }

            if (interaction.customId === "giveaway_entrants") {
                const giveaway = await db.get(`giveaway_${interaction.message.id}`);
                if (!giveaway) {
                    return interaction.reply(privatePayload("This giveaway could not be found."));
                }
                return interaction.reply(entrantsPayload(giveaway));
            }

            if (interaction.customId === "giveaway_manage") {
                const giveaway = await db.get(`giveaway_${interaction.message.id}`);
                if (!giveaway || giveaway.ended || giveaway.cancelled) {
                    return interaction.reply(privatePayload("This giveaway is no longer active."));
                }
                if (!canManageGiveaway(interaction, giveaway)) {
                    return interaction.reply(privatePayload("only the host or someone with Manage Server can manage this"));
                }
                return interaction.reply(managePayload(giveaway, interaction.message.id));
            }

            const manageAction = interaction.customId.match(/^giveaway_manage_(end|pause|cancel):(\d+)$/);
            if (manageAction) {
                await interaction.deferUpdate();
                const [, action, messageId] = manageAction;
                const key = `giveaway_${messageId}`;
                const giveaway = await db.get(key);

                if (!giveaway || giveaway.ended || giveaway.cancelled) {
                    return interaction.editReply(privatePayload("This giveaway is no longer active."));
                }
                if (!canManageGiveaway(interaction, giveaway)) {
                    return interaction.editReply(privatePayload("only the host or someone with Manage Server can manage this"));
                }

                if (action === "pause") {
                    if (giveaway.paused) {
                        giveaway.endTime = Date.now() + Math.max(1000, Number(giveaway.remainingMs) || 0);
                        giveaway.paused = false;
                        delete giveaway.remainingMs;
                    } else {
                        giveaway.remainingMs = Math.max(0, Number(giveaway.endTime) - Date.now());
                        giveaway.paused = true;
                    }
                    await db.set(key, giveaway);
                    await updateGiveawayMessage(client, giveaway).catch((error) => {
                        console.warn("GIVEAWAY PAUSE MESSAGE UPDATE ERROR:", error?.message || String(error));
                    });
                    return interaction.editReply(managePayload(giveaway, messageId));
                }

                const result = await finishGiveaway(client, giveaway, { cancelled: action === "cancel" });
                if (!result.ok) {
                    return interaction.editReply(privatePayload("This giveaway is already being updated or is no longer active."));
                }
                const endMessage = action === "cancel"
                    ? `## ${giveaway.prize}\nGiveaway cancelled.`
                    : `## ${giveaway.prize}\nGiveaway ended · ${result.winners.length} winner${result.winners.length === 1 ? "" : "s"} selected.`;
                return interaction.editReply(privatePayload(endMessage));
            }

            // ABOUT MODAL
            if (interaction.customId === "about_edit") {

                const modal = new ModalBuilder()
                    .setCustomId("profile_about")
                    .setTitle("Edit About");

                const bio = new TextInputBuilder()
                    .setCustomId("bio")
                    .setLabel("Biography")
                    .setStyle(TextInputStyle.Paragraph)
                    .setRequired(false)
                    .setMaxLength(250);

                const birthday = new TextInputBuilder()
                    .setCustomId("birthday")
                    .setLabel("Birthday")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const pronouns = new TextInputBuilder()
                    .setCustomId("pronouns")
                    .setLabel("Pronouns")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const theme = new TextInputBuilder()
                    .setCustomId("theme")
                    .setLabel("Theme Colour (Hex)")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const banner = new TextInputBuilder()
                    .setCustomId("banner")
                    .setLabel("Banner URL")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(bio),
                    new ActionRowBuilder().addComponents(birthday),
                    new ActionRowBuilder().addComponents(pronouns),
                    new ActionRowBuilder().addComponents(theme),
                    new ActionRowBuilder().addComponents(banner)
                );

                return interaction.showModal(modal);
            }

        // SOCIAL MODAL
            if (interaction.customId === "social_edit") {

                const modal = new ModalBuilder()
                    .setCustomId("profile_social")
                    .setTitle("Edit Socials");

                const instagram = new TextInputBuilder()
                    .setCustomId("instagram")
                    .setLabel("Instagram")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const youtube = new TextInputBuilder()
                    .setCustomId("youtube")
                    .setLabel("YouTube")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const twitter = new TextInputBuilder()
                    .setCustomId("twitter")
                    .setLabel("Twitter / X")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const twitch = new TextInputBuilder()
                    .setCustomId("twitch")
                    .setLabel("Twitch")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                const website = new TextInputBuilder()
                    .setCustomId("website")
                    .setLabel("Website")
                    .setStyle(TextInputStyle.Short)
                    .setRequired(false);

                modal.addComponents(
                    new ActionRowBuilder().addComponents(instagram),
                    new ActionRowBuilder().addComponents(youtube),
                    new ActionRowBuilder().addComponents(twitter),
                    new ActionRowBuilder().addComponents(twitch),
                    new ActionRowBuilder().addComponents(website)
                );

                return interaction.showModal(modal);
            }

        }

        // =========================
        // MODAL SUBMITS
        // =========================

        if (!interaction.isModalSubmit()) return;

              if (interaction.customId === "profile_about") {

            await profileDB.set(interaction.user.id, {
                bio: interaction.fields.getTextInputValue("bio"),
                birthday: interaction.fields.getTextInputValue("birthday"),
                pronouns: interaction.fields.getTextInputValue("pronouns"),
                theme: interaction.fields.getTextInputValue("theme"),
                banner: interaction.fields.getTextInputValue("banner")
            });

            return interaction.reply({
                content: "✅ Your **About** profile has been updated!",
                ephemeral: true
            });
        }

        if (interaction.customId === "profile_social") {

            await profileDB.set(interaction.user.id, {
                instagram: interaction.fields.getTextInputValue("instagram"),
                youtube: interaction.fields.getTextInputValue("youtube"),
                twitter: interaction.fields.getTextInputValue("twitter"),
                twitch: interaction.fields.getTextInputValue("twitch"),
                website: interaction.fields.getTextInputValue("website")
            });

            return interaction.reply({
                content: "✅ Your **Socials** have been updated!",
                ephemeral: true
            });
        }

    });

};
