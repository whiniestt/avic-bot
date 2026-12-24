const { SlashCommandBuilder, ChannelType } = require("discord.js");
const prefixCommand = require("../voicemaster");

const data = new SlashCommandBuilder()
  .setName("voicemaster")
  .setDescription("Manage temporary VoiceMaster channels")
  .addSubcommand(s => s.setName("add").setDescription("Add a voice generator").addChannelOption(o => o.setName("channel").setDescription("Existing voice channel").setRequired(true).addChannelTypes(ChannelType.GuildVoice)))
  .addSubcommand(s => s.setName("ban").setDescription("Ban a member from your temporary channel").addUserOption(o => o.setName("member").setDescription("Member to ban").setRequired(true)))
  .addSubcommand(s => s.setName("chatlock").setDescription("Lock chat in your temporary channel"))
  .addSubcommand(s => s.setName("chatunlock").setDescription("Unlock chat in your temporary channel"))
  .addSubcommand(s => s.setName("claim").setDescription("Claim an abandoned temporary channel"))
  .addSubcommand(s => s.setName("config").setDescription("Show this server's VoiceMaster configuration"))
  .addSubcommand(s => s.setName("edit").setDescription("Edit a voice generator").addChannelOption(o => o.setName("generator").setDescription("Registered generator").setRequired(true).addChannelTypes(ChannelType.GuildVoice)).addStringOption(o => o.setName("setting").setDescription("Setting to change").setRequired(true).addChoices({name:"Limit",value:"limit"},{name:"Privacy",value:"privacy"},{name:"Category",value:"category"})).addStringOption(o => o.setName("value").setDescription("New value").setRequired(true)))
  .addSubcommand(s => s.setName("hide").setDescription("Hide your temporary channel"))
  .addSubcommand(s => s.setName("interface").setDescription("Post the control panel").addChannelOption(o => o.setName("channel").setDescription("Text channel (defaults to this channel)").setRequired(false).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
  .addSubcommand(s => s.setName("limit").setDescription("Set your temporary channel's user limit").addIntegerOption(o => o.setName("number").setDescription("0 to 99; 0 means unlimited").setMinValue(0).setMaxValue(99).setRequired(true)))
  .addSubcommand(s => s.setName("lock").setDescription("Lock your temporary channel"))
  .addSubcommand(s => s.setName("permit").setDescription("Allow a member to join your temporary channel").addUserOption(o => o.setName("member").setDescription("Member to permit").setRequired(true)))
  .addSubcommand(s => s.setName("remove").setDescription("Remove a voice generator").addChannelOption(o => o.setName("channel").setDescription("Generator to remove").setRequired(true).addChannelTypes(ChannelType.GuildVoice)))
  .addSubcommand(s => s.setName("rename").setDescription("Rename your temporary channel").addStringOption(o => o.setName("name").setDescription("New channel name").setRequired(true).setMaxLength(100)))
  .addSubcommand(s => s.setName("reset").setDescription("Reset VoiceMaster configuration"))
  .addSubcommand(s => s.setName("setup").setDescription("Create a VoiceMaster category and generator"))
  .addSubcommand(s => s.setName("transfer").setDescription("Transfer channel ownership").addUserOption(o => o.setName("member").setDescription("New owner in your channel").setRequired(true)))
  .addSubcommand(s => s.setName("unhide").setDescription("Reveal your temporary channel"))
  .addSubcommand(s => s.setName("unlock").setDescription("Unlock your temporary channel"));

module.exports = {
  data,
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const channel = interaction.options.getChannel("channel");
    const generator = interaction.options.getChannel("generator");
    const user = interaction.options.getUser("member");
    const setting = interaction.options.getString("setting");
    const value = interaction.options.getString("value");
    const args = [sub];
    if (sub === "add" || sub === "remove") args.push(channel.id);
    if (sub === "ban" || sub === "permit" || sub === "transfer") args.push(user.id);
    if (sub === "edit") args.push(generator.id, setting, value);
    if (sub === "interface" && channel) args.push(channel.id);
    if (sub === "limit") args.push(String(interaction.options.getInteger("number")));
    if (sub === "rename") args.push(interaction.options.getString("name"));

    const message = {
      guild: interaction.guild,
      member: interaction.member,
      channel: interaction.channel,
      author: interaction.user,
      reply: async payload => {
        if (interaction.deferred || interaction.replied) return interaction.followUp(payload);
        return interaction.reply(payload);
      }
    };
    return prefixCommand.execute(message, args, interaction.client);
  }
};
