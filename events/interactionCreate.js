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
    componentsV2Payload,
    privatePayload,
    entrantsPayload,
    entrantsPageModal,
    managePayload,
    cancelConfirmationPayload,
    claimGiveaway,
    rerollGiveaway,
    uniqueEntrantIds,
    getEntryBonuses,
    finishGiveaway,
    setGiveawayPaused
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

            const claimAction = interaction.customId.match(/^giveaway_claim:(\d+)$/);
            if (claimAction) {
                await interaction.deferReply({ flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
                const result = await claimGiveaway(client, claimAction[1], interaction.user.id);
                if (result.ok) return interaction.editReply(privatePayload("your prize is marked as claimed — gg!"));
                if (result.reason === "already-claimed") {
                    return interaction.editReply(privatePayload("you've already claimed this prize."));
                }
                if (result.reason === "not-winner") {
                    return interaction.editReply(privatePayload("only selected winners can claim this prize."));
                }
                return interaction.editReply(privatePayload("this giveaway is no longer claimable."));
            }

            const entrantsAction = interaction.customId.match(/^giveaway_entrants_(back|next|delete|jump):(\d+)(?::(\d+))?$/);
            if (entrantsAction) {
                const [, action, giveawayId, pageValue] = entrantsAction;
                if (action === "delete") {
                    await interaction.deferUpdate();
                    return interaction.deleteReply();
                }
                const giveaway = await db.get("giveaway_" + giveawayId);
                if (!giveaway) return interaction.reply(privatePayload("This giveaway could not be found."));
                const totalPages = Math.max(1, Math.ceil(uniqueEntrantIds(giveaway).length / 7));
                if (action === "jump") return interaction.showModal(entrantsPageModal(giveawayId, totalPages));
                const currentPage = Math.min(totalPages, Math.max(1, Number(pageValue) || 1));
                const nextPage = action === "back" ? currentPage - 1 : currentPage + 1;
                return interaction.update(await entrantsPayload(client, giveaway, nextPage));
            }

            if (interaction.customId === "giveaway_entrants") {
                const giveaway = await db.get("giveaway_" + interaction.message.id);
                if (!giveaway) return interaction.reply(privatePayload("This giveaway could not be found."));
                return interaction.reply(await entrantsPayload(client, giveaway, 1));
            }

            if (interaction.customId === "giveaway_manage") {
                const giveaway = await db.get(`giveaway_${interaction.message.id}`);
                if (!giveaway || giveaway.cancelled) {
                    return interaction.reply(privatePayload("This giveaway is no longer available."));
                }
                if (!canManageGiveaway(interaction, giveaway)) {
                    return interaction.reply(privatePayload("only the host or someone with Manage Server can manage this"));
                }
                return interaction.reply(managePayload(giveaway, interaction.message.id));
            }

            const commandCancelAction = interaction.customId.match(/^giveaway_command_cancel_(yes|keep):(\d+)$/);
            if (commandCancelAction) {
                const [, choice, messageId] = commandCancelAction;
                const giveaway = await db.get(`giveaway_${messageId}`);
                if (!giveaway || giveaway.guildId !== interaction.guildId || giveaway.ended || giveaway.cancelled) {
                    return interaction.reply(privatePayload("This giveaway is no longer active."));
                }
                if (!canManageGiveaway(interaction, giveaway)) {
                    return interaction.reply(privatePayload("only the host or someone with Manage Server can manage this"));
                }

                await interaction.deferUpdate();
                if (choice === "keep") {
                    return interaction.editReply(componentsV2Payload(`-# ⋆ manage\n## ${giveaway.prize}\nkept running`));
                }

                const result = await finishGiveaway(client, giveaway, { cancelled: true });
                if (!result.ok) {
                    return interaction.editReply(componentsV2Payload("This giveaway is already being updated or is no longer active."));
                }
                return interaction.editReply(componentsV2Payload(`-# ⋆ giveaway · cancelled\n## ${giveaway.prize}\nGiveaway cancelled. No one will win.`));
            }

            const manageAction = interaction.customId.match(/^giveaway_manage_(end|pause|cancel|cancel_yes|cancel_keep|reroll):(\d+)$/);
            if (manageAction) {
                await interaction.deferUpdate();
                const [, action, messageId] = manageAction;
                const key = `giveaway_${messageId}`;
                const giveaway = await db.get(key);

                if (!giveaway || giveaway.cancelled) {
                    return interaction.editReply(privatePayload("This giveaway is no longer available."));
                }
                if (!canManageGiveaway(interaction, giveaway)) {
                    return interaction.editReply(privatePayload("only the host or someone with Manage Server can manage this"));
                }

                if (action === "reroll") {
                    if (!giveaway.ended) {
                        return interaction.editReply(privatePayload("This giveaway hasn't ended yet."));
                    }
                    const result = await rerollGiveaway(client, giveaway);
                    if (!result.ok) {
                        const reason = result.reason === "all-claimed"
                            ? "all current winners have already claimed their prizes."
                            : result.reason === "no-alternative"
                                ? "there are no different entrants available to reroll."
                                : "this giveaway can't be rerolled.";
                        return interaction.editReply(privatePayload(`## ${giveaway.prize}\n${reason}`));
                    }
                    return interaction.editReply(managePayload(result.giveaway, messageId));
                }

                if (giveaway.ended) {
                    return interaction.editReply(privatePayload("This giveaway has already ended."));
                }

                if (action === "cancel") {
                    return interaction.editReply(cancelConfirmationPayload(giveaway, messageId));
                }
                if (action === "cancel_keep") {
                    return interaction.editReply(managePayload(giveaway, messageId));
                }
                if (action === "cancel_yes") {
                    const result = await finishGiveaway(client, giveaway, { cancelled: true });
                    if (!result.ok) {
                        return interaction.editReply(privatePayload("This giveaway is already being updated or is no longer active."));
                    }
                    return interaction.editReply(privatePayload(`## ${giveaway.prize}\nGiveaway cancelled.`));
                }

                if (action === "pause") {
                    const result = await setGiveawayPaused(client, giveaway, !giveaway.paused);
                    if (!result.giveaway) {
                        return interaction.editReply(privatePayload("This giveaway is already being updated or is no longer active."));
                    }
                    return interaction.editReply(managePayload(result.giveaway, messageId));
                }

                const result = await finishGiveaway(client, giveaway);
                if (!result.ok) {
                    return interaction.editReply(privatePayload("This giveaway is already being updated or is no longer active."));
                }
                return interaction.editReply(managePayload(result.giveaway, messageId));
            }

            // PROFILE EDIT MENU BUTTONS
            const profileEditAction = interaction.customId.match(/^(about_edit|social_edit):(\d+)$/);
            if (profileEditAction) {
                if (interaction.user.id !== profileEditAction[2]) {
                    return interaction.reply({
                        content: "This menu isn't yours.",
                        ephemeral: true
                    });
                }

                // ABOUT MODAL
                if (profileEditAction[1] === "about_edit") {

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
                if (profileEditAction[1] === "social_edit") {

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

        } // end interaction.isButton()

        // =========================
        // MODAL SUBMITS
        // =========================

        if (!interaction.isModalSubmit()) return;

        const entrantsJump = interaction.customId.match(/^giveaway_entrants_page:(\d+)$/);
        if (entrantsJump) {
            const giveaway = await db.get("giveaway_" + entrantsJump[1]);
            if (!giveaway) return interaction.reply({ content: "This giveaway could not be found.", ephemeral: true });
            const totalPages = Math.max(1, Math.ceil(uniqueEntrantIds(giveaway).length / 7));
            const requestedPage = Number.parseInt(interaction.fields.getTextInputValue("page"), 10);
            if (!Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > totalPages) return interaction.reply(privatePayload("<a:spider_cross:1514728338701287640> Enter a page from 1 to " + totalPages + "."));
            return interaction.update(await entrantsPayload(client, giveaway, requestedPage));
        }

if (!interaction.isModalSubmit()) return;

              if (interaction.customId === "profile_about") {

            const submittedTheme = interaction.fields.getTextInputValue("theme").trim();
            const normalizedTheme = submittedTheme
                ? (submittedTheme.startsWith("#") ? submittedTheme : `#${submittedTheme}`)
                : "";

            if (normalizedTheme && !/^#[0-9a-fA-F]{6}$/.test(normalizedTheme)) {
                return interaction.reply({
                    content: "Please enter a valid 6-digit hex colour, like `1E3049` or `#1E3049`.",
                    ephemeral: true
                });
            }

            const submittedBanner = interaction.fields.getTextInputValue("banner").trim();
            if (submittedBanner) {
                let parsedBanner;
                try { parsedBanner = new URL(submittedBanner); } catch {}
                if (!parsedBanner || !["http:", "https:"].includes(parsedBanner.protocol)) {
                    return interaction.reply({
                        content: "Please enter a valid direct image URL beginning with https://.",
                        ephemeral: true
                    });
                }
            }

            const previousProfile = await profileDB.get(interaction.user.id);
            await profileDB.set(interaction.user.id, {
                ...previousProfile,
                bio: interaction.fields.getTextInputValue("bio"),
                birthday: interaction.fields.getTextInputValue("birthday"),
                pronouns: interaction.fields.getTextInputValue("pronouns"),
                theme: normalizedTheme || previousProfile.theme || "",
                banner: submittedBanner || previousProfile.banner || ""
            });

            return interaction.reply({
                content: "✅ Your **About** profile has been updated! Hex colour and banner saved.",
                ephemeral: true
            });
        }

        if (interaction.customId === "profile_social") {

            const previousProfile = await profileDB.get(interaction.user.id) || {};
            await profileDB.set(interaction.user.id, {
                ...previousProfile,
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
