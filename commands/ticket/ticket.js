const { ChannelType, PermissionFlagsBits, EmbedBuilder, AttachmentBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, RoleSelectMenuBuilder, ChannelSelectMenuBuilder, ContainerBuilder, TextDisplayBuilder, SeparatorBuilder, MessageFlags } = require("discord.js");
const db = require("../../database");
const GREY = 0x2B2D31;
const PAGES = [
  [["add","<user|role>","Add a user or role to the current ticket channel."],["close","","Close the current ticket channel."],["delete","","Delete the current ticket channel."],["panel","[@support-role] [#category]","Deploy a ticket panel in the current channel."],["remove","<user|role>","Remove a user or role from the current ticket channel."],["rename","<name>","Rename the current ticket channel."],["reopen","","Reopen the current archived ticket channel."]],
  [["transcript","","Generate a transcript for the current ticket channel."]]
];
const BUTTONS = {first:"1533527358500503703",previous:"1533532115311005817",delete:"1533526007112400956",next:"1533532139415408881",last:"1533527377727066214"};
const key = id => "fare_ticket_config_" + id;
const recordKey = id => "fare_ticket_channel_" + id;
const idOf = value => value && value.match(/\d{17,20}/)?.[0];
const embed = (color, description) => new EmbedBuilder().setColor(color).setDescription(description);
const error = (m,t) => m.reply({embeds:[embed(0xED4245,"❌ "+t)]});
const success = (m,t) => m.reply({embeds:[embed(0x57F287,"✅ "+t)]});
const config = async id => (await db.get(key(id))) || {categoryId:null,supportRoleId:null,counter:0};

function helpPage(page, user, prefix, disabled=false) {
  const lines = PAGES[page].map(x => "> **\u0060" + prefix + "ticket " + x[0] + (x[1] ? " " + x[1] : "") + "\u0060**\n<:white_arrow:1514714190231769219> " + x[2]).join("\n\n");
  const box = new ContainerBuilder().setAccentColor(GREY)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent("### Fare ticket [8]\n\u0060\u0060\u0060yml\n<..> <required> | [..] [optional]\n\u0060\u0060\u0060\n\n" + lines + "\n\n-# Page " + (page+1) + "/2 | Requested by " + user))
    .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("tickethelp:first").setStyle(ButtonStyle.Secondary).setEmoji({id:BUTTONS.first,name:"first"}).setDisabled(disabled || page===0),
      new ButtonBuilder().setCustomId("tickethelp:previous").setStyle(ButtonStyle.Secondary).setEmoji({id:BUTTONS.previous,name:"previous"}).setDisabled(disabled || page===0),
      new ButtonBuilder().setCustomId("tickethelp:delete").setStyle(ButtonStyle.Secondary).setEmoji({id:BUTTONS.delete,name:"delete"}).setDisabled(disabled),
      new ButtonBuilder().setCustomId("tickethelp:next").setStyle(ButtonStyle.Secondary).setEmoji({id:BUTTONS.next,name:"next"}).setDisabled(disabled || page===1),
      new ButtonBuilder().setCustomId("tickethelp:last").setStyle(ButtonStyle.Secondary).setEmoji({id:BUTTONS.last,name:"last"}).setDisabled(disabled || page===1)
    ));
  return {flags:MessageFlags.IsComponentsV2,components:[box]};
}
async function showHelp(m,prefix) {
  let page=0;
  const sent=await m.reply(helpPage(page,m.author.username,prefix));
  const collector=sent.createMessageComponentCollector({filter:i=>i.customId.startsWith("tickethelp:"),time:180000});
  collector.on("collect",async i=>{
    if(i.user.id!==m.author.id) return i.reply({content:"This ticket help menu isn't yours.",ephemeral:true});
    const action=i.customId.split(":")[1];
    if(action==="delete"){collector.stop("deleted");return i.message.delete().catch(()=>{});}
    if(action==="first") page=0;
    if(action==="previous") page=Math.max(0,page-1);
    if(action==="next") page=Math.min(1,page+1);
    if(action==="last") page=1;
    return i.update(helpPage(page,m.author.username,prefix));
  });
  collector.on("end",(_,reason)=>{if(reason!=="deleted") sent.edit(helpPage(page,m.author.username,prefix,true)).catch(()=>{});});
}

function setupView(step, cfg, userId, guild, disabled = false) {
  const steps = [
    { title: "Support role", detail: "Choose the role that can view and manage tickets. You can skip this." },
    { title: "Ticket category", detail: "Choose the category where private ticket channels will be created." },
    { title: "Transcript log", detail: "Choose where closed/deleted ticket transcripts should be sent. Optional." },
    { title: "Panel channel", detail: "Choose where Fare should publish the Create Ticket panel." }
  ];
  const role = cfg.supportRoleId ? guild.roles.cache.get(cfg.supportRoleId) : null;
  const category = cfg.categoryId ? guild.channels.cache.get(cfg.categoryId) : null;
  const log = cfg.logChannelId ? guild.channels.cache.get(cfg.logChannelId) : null;
  const panel = cfg.panelChannelId ? guild.channels.cache.get(cfg.panelChannelId) : null;
  const summary = [
    "Support role: " + (role ? role.name : "Not selected"),
    "Ticket category: " + (category ? category.name : "Will create automatically"),
    "Transcript log: " + (log ? "#" + log.name : "Not selected"),
    "Panel channel: " + (panel ? "#" + panel.name : "Current channel")
  ].join("\\n");
  const e = new EmbedBuilder().setColor(GREY)
    .setTitle("Fare Ticket Setup")
    .setDescription("**Step " + (step + 1) + " of 4 — " + steps[step].title + "**\\n" + steps[step].detail + "\\n\\n" + summary)
    .setFooter({ text: "Only the person who started this setup can control it." });
  const rows = [];
  if (step === 0) rows.push(new ActionRowBuilder().addComponents(
    new RoleSelectMenuBuilder().setCustomId("fare_ticket_setup:role").setPlaceholder("Select support role").setMinValues(0).setMaxValues(1).setDisabled(disabled)
  ));
  if (step === 1) rows.push(new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder().setCustomId("fare_ticket_setup:category").setPlaceholder("Select ticket category").setChannelTypes(ChannelType.GuildCategory).setMinValues(0).setMaxValues(1).setDisabled(disabled)
  ));
  if (step === 2) rows.push(new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder().setCustomId("fare_ticket_setup:log").setPlaceholder("Select transcript log channel").setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setMinValues(0).setMaxValues(1).setDisabled(disabled)
  ));
  if (step === 3) rows.push(new ActionRowBuilder().addComponents(
    new ChannelSelectMenuBuilder().setCustomId("fare_ticket_setup:panel").setPlaceholder("Select panel channel").setChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setMinValues(0).setMaxValues(1).setDisabled(disabled)
  ));
  rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("fare_ticket_setup:back").setLabel("Back").setStyle(ButtonStyle.Secondary).setDisabled(disabled || step === 0),
    new ButtonBuilder().setCustomId("fare_ticket_setup:skip").setLabel("Skip").setStyle(ButtonStyle.Secondary).setDisabled(disabled || step === 1),
    new ButtonBuilder().setCustomId("fare_ticket_setup:next").setLabel(step === 3 ? "Finish Setup" : "Next").setStyle(ButtonStyle.Primary).setDisabled(disabled)
  ));
  return { embeds: [e], components: rows };
}
async function runSetup(m, existing) {
  const cfg = { ...existing };
  let step = 0;
  const sent = await m.reply(setupView(step, cfg, m.author.id, m.guild));
  const collector = sent.createMessageComponentCollector({
    filter: i => i.customId.startsWith("fare_ticket_setup:"),
    time: 300000
  });
  collector.on("collect", async i => {
    if (i.user.id !== m.author.id) return i.reply({ content: "This setup wizard belongs to someone else.", ephemeral: true });
    const [ , action ] = i.customId.split(":");
    if (action === "role") cfg.supportRoleId = i.values[0] || null;
    if (action === "category") cfg.categoryId = i.values[0] || null;
    if (action === "log") cfg.logChannelId = i.values[0] || null;
    if (action === "panel") cfg.panelChannelId = i.values[0] || null;
    if (action === "back") step = Math.max(0, step - 1);
    if (action === "skip") {
      if (step === 0) cfg.supportRoleId = null;
      if (step === 2) cfg.logChannelId = null;
      step = Math.min(3, step + 1);
    }
    if (action === "next" && step < 3) {
      step++;
      return i.update(setupView(step, cfg, m.author.id, m.guild));
    }
    if (action === "next" && step === 3) {
      try {
        let category = cfg.categoryId ? await m.guild.channels.fetch(cfg.categoryId).catch(() => null) : null;
        if (!category || category.type !== ChannelType.GuildCategory) {
          category = await m.guild.channels.create({ name: "〢 Support Tickets", type: ChannelType.GuildCategory });
          cfg.categoryId = category.id;
        }
        if (cfg.supportRoleId && !m.guild.roles.cache.has(cfg.supportRoleId)) cfg.supportRoleId = null;
        if (cfg.logChannelId) {
          const log = await m.guild.channels.fetch(cfg.logChannelId).catch(() => null);
          if (!log?.isTextBased()) cfg.logChannelId = null;
        }
        const panelChannel = cfg.panelChannelId
          ? await m.guild.channels.fetch(cfg.panelChannelId).catch(() => null)
          : m.channel;
        if (!panelChannel?.isTextBased()) throw new Error("The selected panel channel is unavailable.");
        cfg.panelChannelId = panelChannel.id;
        await db.set(key(m.guild.id), cfg);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("fare_ticket:create").setLabel("Create Ticket").setEmoji("🎫").setStyle(ButtonStyle.Primary)
        );
        await panelChannel.send({
          embeds: [new EmbedBuilder().setColor(GREY).setAuthor({ name: m.guild.name + " Support", iconURL: m.guild.iconURL() || undefined }).setTitle("Create a ticket").setDescription("Press the button below to open a private support ticket. Please describe your issue clearly.")],
          components: [row]
        });
        collector.stop("completed");
        return i.update({ embeds: [embed(0x57F287, "✅ Ticket setup completed.\\n\\nCategory: " + category.name + "\\nPanel: <#" + panelChannel.id + ">\\nSupport role: " + (cfg.supportRoleId ? "<@&" + cfg.supportRoleId + ">" : "Not set") + "\\nTranscript log: " + (cfg.logChannelId ? "<#" + cfg.logChannelId + ">" : "Not set"))], components: [] });
      } catch (err) {
        console.error("TICKET SETUP ERROR:", err);
        return i.reply({ content: "Setup failed: " + err.message, ephemeral: true });
      }
    }
    return i.update(setupView(step, cfg, m.author.id, m.guild));
  });
  collector.on("end", (_, reason) => {
    if (reason !== "completed") sent.edit(setupView(step, cfg, m.author.id, m.guild, true)).catch(() => {});
  });
}

async function transcript(channel) {
  const messages = [];
  let before;
  // Discord returns at most 100 messages per request; paginate up to 1,000.
  for (let page = 0; page < 10; page++) {
    const batch = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    if (!batch.size) break;
    messages.push(...batch.values());
    before = batch.last().id;
    if (batch.size < 100) break;
  }
  const rows = messages.sort((a, b) => a.createdTimestamp - b.createdTimestamp).map(m => {
    const files = [...m.attachments.values()].map(a => a.url).join(" ");
    return "[" + new Date(m.createdTimestamp).toISOString() + "] " + m.author.tag + ": " + (m.cleanContent || "") + (files ? " | Attachments: " + files : "");
  });
  return new AttachmentBuilder(Buffer.from(rows.join("\n") || "No messages.", "utf8"), { name: "ticket-" + channel.id + "-transcript.txt" });
}
async function closeTicket(channel,actor) {
  const rec=await db.get(recordKey(channel.id));
  if(!rec || rec.status!=="open") return "This is not an open Fare ticket.";
  const member=await channel.guild.members.fetch(actor.id).catch(()=>null);
  const cfg=await config(channel.guild.id);
  const permitted = rec.ownerId === actor.id
    || member?.permissions.has(PermissionFlagsBits.ManageChannels)
    || member?.permissions.has(PermissionFlagsBits.ManageGuild)
    || (cfg.supportRoleId && member?.roles.cache.has(cfg.supportRoleId));
  if(!permitted) return "Only the ticket owner or support team can close this ticket.";
  await channel.permissionOverwrites.edit(rec.ownerId,{SendMessages:false});
  if(cfg.supportRoleId) await channel.permissionOverwrites.edit(cfg.supportRoleId,{SendMessages:false}).catch(()=>{});
  rec.status="closed"; rec.closedAt=Date.now(); await db.set(recordKey(channel.id),rec);
  await channel.setTopic("ticket-owner:"+rec.ownerId+" | ticket-status:closed");
  const row=new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId("fare_ticket:reopen").setLabel("Reopen").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("fare_ticket:transcript").setLabel("Transcript").setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId("fare_ticket:delete").setLabel("Delete").setStyle(ButtonStyle.Danger)
  );
  await channel.send({embeds:[embed(GREY,"🔒 Ticket closed by <@"+actor.id+">.")],components:[row]});
  return null;
}
async function createTicket(i) {
  const guild=i.guild, cfg=await config(guild.id), user=i.user;
  const open=guild.channels.cache.find(c=>c.type===ChannelType.GuildText && c.topic?.includes("ticket-owner:"+user.id) && c.topic?.includes("ticket-status:open"));
  if(open) return i.reply({content:"You already have an open ticket: "+open,ephemeral:true});
  if(!cfg.categoryId || !guild.channels.cache.has(cfg.categoryId)) return i.reply({content:"Tickets are not configured. Ask an administrator to run ,ticket panel.",ephemeral:true});
  cfg.counter=(cfg.counter||0)+1; await db.set(key(guild.id),cfg);
  const slug=user.username.toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,16)||"member";
  const overwrites=[
    {id:guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
    {id:user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles]},
    {id:guild.members.me.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageChannels]}
  ];
  if(cfg.supportRoleId && guild.roles.cache.has(cfg.supportRoleId)) overwrites.push({id:cfg.supportRoleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory]});
  const ch=await guild.channels.create({name:"ticket-"+String(cfg.counter).padStart(4,"0")+"-"+slug,type:ChannelType.GuildText,parent:cfg.categoryId,topic:"ticket-owner:"+user.id+" | ticket-status:open",permissionOverwrites:overwrites});
  await db.set(recordKey(ch.id),{ownerId:user.id,status:"open",number:cfg.counter,createdAt:Date.now()});
  const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("fare_ticket:close").setLabel("Close Ticket").setStyle(ButtonStyle.Secondary));
  await ch.send({content:user.toString()+(cfg.supportRoleId?" <@&"+cfg.supportRoleId+">":""),embeds:[new EmbedBuilder().setColor(GREY).setTitle("Ticket #"+cfg.counter).setDescription("Thanks for opening a ticket. Describe your issue here and our support team will respond.").addFields({name:"Opened by",value:user.tag,inline:true},{name:"Status",value:"Open",inline:true}).setTimestamp()],components:[row],allowedMentions:{users:[user.id],roles:cfg.supportRoleId?[cfg.supportRoleId]:[]}});
  return i.reply({content:"Your ticket has been created: "+ch,ephemeral:true});
}
module.exports={
 name:"ticket",aliases:["tickets"],
 async execute(m,args){
  if(!m.guild) return error(m,"This command only works in a server.");
  const prefixList=await db.get("server_prefixes_"+m.guild.id);
  const prefix=Array.isArray(prefixList)&&prefixList[0]||",";
  const sub=(args[0]||"help").toLowerCase(), rec=await db.get(recordKey(m.channel.id));
  const manager = m.member.permissions.has(PermissionFlagsBits.ManageChannels)
    || m.member.permissions.has(PermissionFlagsBits.ManageGuild);
  const cfgForAccess = rec ? await config(m.guild.id) : null;
  const ticketManager = manager
    || Boolean(cfgForAccess?.supportRoleId && m.member.roles.cache.has(cfgForAccess.supportRoleId));
  if(sub==="help") return showHelp(m,prefix);
  if(sub==="setup") {
   if(!manager) return error(m,"You need Manage Channels or Manage Server to run ticket setup.");
   return runSetup(m, await config(m.guild.id));
  }
  if(sub==="panel"){
   if(!manager) return error(m,"You need Manage Channels or Manage Server to deploy a panel.");
   const cfg=await config(m.guild.id), roleId=idOf(args[1]), catId=idOf(args[2]);
   if(roleId){if(!m.guild.roles.cache.has(roleId)) return error(m,"Support role not found.");cfg.supportRoleId=roleId;}
   if(catId){const cat=await m.guild.channels.fetch(catId).catch(()=>null);if(!cat||cat.type!==ChannelType.GuildCategory)return error(m,"Provide a valid category mention or ID.");cfg.categoryId=cat.id;}
   if(!cfg.categoryId||!m.guild.channels.cache.has(cfg.categoryId)){const cat=await m.guild.channels.create({name:"〢 Support Tickets",type:ChannelType.GuildCategory});cfg.categoryId=cat.id;}
   await db.set(key(m.guild.id),cfg);
   const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("fare_ticket:create").setLabel("Create Ticket").setEmoji("🎫").setStyle(ButtonStyle.Primary));
   await m.channel.send({embeds:[new EmbedBuilder().setColor(GREY).setAuthor({name:m.guild.name+" Support",iconURL:m.guild.iconURL()||undefined}).setTitle("Create a ticket").setDescription("Press the button below to open a private support ticket. Please describe your issue clearly.")],components:[row]});
   return success(m,"Ticket panel deployed in this channel.");
  }
  if(["add","remove","close","delete","rename","reopen","transcript"].includes(sub)&&!rec) return error(m,"Use this command inside a Fare ticket channel.");
  if(sub==="add"||sub==="remove"){
   if(!ticketManager&&rec.ownerId!==m.author.id)return error(m,"Only the ticket owner or support team can manage access.");
   const id=idOf(args[1]); if(!id)return error(m,"Usage: "+prefix+"ticket "+sub+" <user|role>");
   const role=m.guild.roles.cache.get(id), member=await m.guild.members.fetch(id).catch(()=>null), target=role||member;
   if(!target)return error(m,"Provide a valid member or role.");
   if(sub==="add") await m.channel.permissionOverwrites.edit(id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
   else {if(id===rec.ownerId)return error(m,"You cannot remove the ticket owner.");await m.channel.permissionOverwrites.delete(id).catch(()=>{});}
   return success(m,(role?"Role "+role.name:"Member "+member.user.tag)+(sub==="add"?" added to":" removed from")+" this ticket.");
  }
  if(sub==="close"){const err=await closeTicket(m.channel,m.author);return err?error(m,err):success(m,"Ticket closed.");}
  if(sub==="reopen"){
   if(!ticketManager&&rec.ownerId!==m.author.id)return error(m,"Only the ticket owner or support team can reopen this ticket.");
   if(rec.status!=="closed")return error(m,"This ticket is already open.");
   await m.channel.permissionOverwrites.edit(rec.ownerId,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
   const cfg=await config(m.guild.id);if(cfg.supportRoleId)await m.channel.permissionOverwrites.edit(cfg.supportRoleId,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true}).catch(()=>{});
   rec.status="open";await db.set(recordKey(m.channel.id),rec);await m.channel.setTopic("ticket-owner:"+rec.ownerId+" | ticket-status:open");
   return success(m,"Ticket reopened.");
  }
  if(sub==="rename"){
   if(!ticketManager&&rec.ownerId!==m.author.id)return error(m,"Only the ticket owner or support team can rename this ticket.");
   const name=args.slice(1).join("-").toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,90);if(!name)return error(m,"Usage: "+prefix+"ticket rename <name>");
   await m.channel.setName(name);return success(m,"Ticket renamed to "+name+".");
  }
  if(sub==="transcript"){
   if(!ticketManager&&rec.ownerId!==m.author.id)return error(m,"Only the ticket owner or support team can generate transcripts.");
   return m.reply({embeds:[embed(GREY,"📄 Ticket transcript generated.")],files:[await transcript(m.channel)]});
  }
  if(sub==="delete"){
   if(!ticketManager)return error(m,"Only the ticket owner or support team can delete this ticket.");
   const file = await transcript(m.channel).catch(() => null);
   const cfg = await config(m.guild.id);
   if (file && cfg.logChannelId) {
     const log = await m.guild.channels.fetch(cfg.logChannelId).catch(() => null);
     if (log?.isTextBased()) await log.send({ content: "Ticket transcript: " + m.channel.name, files: [file] }).catch(() => {});
   }
   await db.delete(recordKey(m.channel.id));await m.reply({embeds:[embed(GREY,"🗑️ Ticket will be deleted in 3 seconds.")]});
   return setTimeout(()=>m.channel.delete("Ticket deleted by "+m.author.tag).catch(()=>{}),3000);
  }
  return showHelp(m,prefix);
 },
 async handleInteraction(i){
  if(!i.isButton()||!i.customId.startsWith("fare_ticket:"))return false;
  const action=i.customId.split(":")[1];
  if(action==="create")return createTicket(i);
  const rec=await db.get(recordKey(i.channelId));if(!rec)return i.reply({content:"This is not a Fare ticket.",ephemeral:true});
  if(action==="close"){const err=await closeTicket(i.channel,i.user);return i.reply({content:err||"Ticket closed.",ephemeral:true});}
  const member = await i.guild.members.fetch(i.user.id).catch(() => null);
  const cfg = await config(i.guildId);
  const manager = rec.ownerId === i.user.id
    || member?.permissions.has(PermissionFlagsBits.ManageChannels)
    || member?.permissions.has(PermissionFlagsBits.ManageGuild)
    || (cfg.supportRoleId && member?.roles.cache.has(cfg.supportRoleId));
  if(!manager)return i.reply({content:"Only the ticket owner or support team can use this control.",ephemeral:true});
  if(action==="transcript")return i.reply({content:"Transcript generated.",files:[await transcript(i.channel)],ephemeral:true});
  if(action==="reopen"){
   await i.channel.permissionOverwrites.edit(rec.ownerId,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
   const cfg=await config(i.guildId);if(cfg.supportRoleId)await i.channel.permissionOverwrites.edit(cfg.supportRoleId,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true}).catch(()=>{});
   rec.status="open";await db.set(recordKey(i.channelId),rec);await i.channel.setTopic("ticket-owner:"+rec.ownerId+" | ticket-status:open");
   return i.reply({content:"Ticket reopened.",ephemeral:true});
  }
  if(action==="delete"){
   if(!manager)return i.reply({content:"Only the ticket owner or support team can delete this ticket.",ephemeral:true});
   await db.delete(recordKey(i.channelId));await i.reply({content:"Ticket will be deleted in 3 seconds.",ephemeral:true});
   setTimeout(()=>i.channel.delete("Ticket deleted").catch(()=>{}),3000);return true;
  }
  return false;
 }
};
