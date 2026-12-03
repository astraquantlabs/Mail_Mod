import { SlashCommandBuilder,ChannelType,PermissionFlagsBits } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { UNAUTHORIZED_SETUP_MESSAGE } from "../core/command-dispatcher";
import { hasAccess } from "../core/permission-guard";
import { findTicketByChannel,setTicketClaim,closeTicket,reopenTicket,setTicketPriority,setTicketCategory,ticketTranscript,storeTicketMessage,blockModmailUser,unblockModmailUser,searchTickets } from "../modules/modmail/repository";
import { setModmailCategory,setModmailRetentionDays } from "../database/repositories/guild-settings";
import { sendModmailLog } from "../modules/modmail/logging";
import { buildHtmlTranscript } from "../modules/modmail/transcript";
import { normalizeSnippetName } from "../modules/modmail/snippets";
import { sendModmailFeedbackPrompt } from "../modules/modmail/feedback";
import { saveModmailSnippet, getModmailSnippet, listModmailSnippets, deleteModmailSnippet } from "../modules/modmail/repository";
const slash=new SlashCommandBuilder().setName("modmail").setDescription("Configure or manage modmail tickets.")
 .addSubcommand(s=>s.setName("setup").setDescription("Set the private ticket category.").addChannelOption(o=>o.setName("category").setDescription("Private category").addChannelTypes(ChannelType.GuildCategory).setRequired(true)))
 .addSubcommand(s=>s.setName("claim").setDescription("Claim the current ticket."))
 .addSubcommand(s=>s.setName("close").setDescription("Close the current ticket."))
 .addSubcommand(s=>s.setName("reopen").setDescription("Reopen the current ticket."))
 .addSubcommand(s=>s.setName("priority").setDescription("Set ticket priority.").addStringOption(o=>o.setName("level").setDescription("Priority").setRequired(true).addChoices({name:"Normal",value:"0"},{name:"High",value:"1"},{name:"Urgent",value:"2"})))
 .addSubcommand(s=>s.setName("reply").setDescription("Reply to the ticket user.").addStringOption(o=>o.setName("message").setDescription("Reply text").setRequired(true)))
 .addSubcommand(s=>s.setName("note").setDescription("Add an internal ticket note.").addStringOption(o=>o.setName("message").setDescription("Internal note").setRequired(true)))
 .addSubcommand(s=>s.setName("transcript").setDescription("Export the ticket transcript as a text file."))
 .addSubcommand(s=>s.setName("transcript-html").setDescription("Export a safe HTML transcript."))
 .addSubcommand(s=>s.setName("category").setDescription("Set the ticket category.").addStringOption(o=>o.setName("value").setDescription("Category").setRequired(true).addChoices({name:"General",value:"general"},{name:"Technical",value:"technical"},{name:"Billing",value:"billing"},{name:"Account",value:"account"},{name:"Other",value:"other"})))
 .addSubcommand(s=>s.setName("add-staff").setDescription("Grant a member access to this ticket.").addUserOption(o=>o.setName("user").setDescription("Staff member").setRequired(true)))
 .addSubcommand(s=>s.setName("remove-staff").setDescription("Remove direct member access from this ticket.").addUserOption(o=>o.setName("user").setDescription("Member").setRequired(true)))
 .addSubcommand(s=>s.setName("block").setDescription("Block the current ticket user from modmail.").addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
 .addSubcommand(s=>s.setName("unblock").setDescription("Unblock a user.").addUserOption(o=>o.setName("user").setDescription("User").setRequired(true)))
 .addSubcommand(s=>s.setName("search").setDescription("Find a user's tickets.").addUserOption(o=>o.setName("user").setDescription("User").setRequired(true)))
 .addSubcommand(s=>s.setName("snippet-add").setDescription("Create or update a shared reply snippet.").addStringOption(o=>o.setName("name").setDescription("Snippet name").setMaxLength(32).setRequired(true)).addStringOption(o=>o.setName("content").setDescription("Reply text").setMaxLength(1000).setRequired(true)))
 .addSubcommand(s=>s.setName("snippet-remove").setDescription("Delete a shared reply snippet.").addStringOption(o=>o.setName("name").setDescription("Snippet name").setRequired(true)))
 .addSubcommand(s=>s.setName("snippet-list").setDescription("List shared reply snippets."))
 .addSubcommand(s=>s.setName("snippet-use").setDescription("Send a shared reply snippet to the ticket user.").addStringOption(o=>o.setName("name").setDescription("Snippet name").setRequired(true)))
 .addSubcommand(s=>s.setName("retention").setDescription("Set closed-ticket retention in days.").addIntegerOption(o=>o.setName("days").setDescription("30–365 days; default 90").setMinValue(30).setMaxValue(365).setRequired(true)));
export const modmailCommand:BotCommand={name:"modmail",description:"Configure and manage private support tickets.",access:"staff",slash,
 async execute(ctx){
  if(!ctx.guildId||!ctx.member){await ctx.reply("Use this command in a server.");return;}
  const[sub,...args]=ctx.args;
  if(sub==="setup"){
   if(!hasAccess("admin",ctx.member)){await ctx.reply(UNAUTHORIZED_SETUP_MESSAGE);return;}
   const id=args[0]?.match(/\d{17,20}/u)?.[0];if(!id){await ctx.reply("Select a category.");return;}
   const channel=await ctx.client.channels.fetch(id).catch(()=>null);if(!channel||channel.type!==ChannelType.GuildCategory||channel.guildId!==ctx.guildId){await ctx.reply("Invalid category.");return;}
   setModmailCategory(ctx.guildId,id);await ctx.reply("Modmail category configured: "+channel.name);return;
  }
  if(sub==="retention"){
   if(!hasAccess("admin",ctx.member)){await ctx.reply(UNAUTHORIZED_SETUP_MESSAGE);return;}
   const days=Number(args[0]);if(!Number.isInteger(days)||days<30||days>365){await ctx.reply("Retention must be 30–365 days.");return;}
   setModmailRetentionDays(ctx.guildId,days);await ctx.reply("Closed modmail tickets and their transcripts will be pruned after "+days+" days.");return;
  }
  if(sub==="snippet-add"||sub==="snippet-remove"){
   if(!hasAccess("admin",ctx.member)){await ctx.reply(UNAUTHORIZED_SETUP_MESSAGE);return;}
   const name=normalizeSnippetName(args[0]);if(!name){await ctx.reply("Snippet names must be 1–32 characters using letters, numbers, underscore, or hyphen.");return;}
   if(sub==="snippet-add"){const content=args.slice(1).join(" ").trim();if(!content||content.length>1000){await ctx.reply("Provide snippet content up to 1000 characters.");return;}saveModmailSnippet(ctx.guildId,name,content,ctx.userId);await ctx.reply("Snippet "+name+" saved.");}
   else await ctx.reply(deleteModmailSnippet(ctx.guildId,name)?"Snippet "+name+" deleted.":"Snippet not found.");
   return;
  }
  if(sub==="snippet-list"){const names=listModmailSnippets(ctx.guildId);await ctx.reply(names.length?"Snippets: "+names.join(", "):"No snippets configured.");return;}
  if(sub==="unblock"||sub==="search"){
   const userId=args[0]?.match(/\d{17,20}/u)?.[0];if(!userId){await ctx.reply("Select a user.");return;}
   if(sub==="unblock"){unblockModmailUser(ctx.guildId,userId);await ctx.reply("User unblocked from modmail.");return;}
   const rows=searchTickets(ctx.guildId,userId);await ctx.reply(rows.length?rows.map(t=>"#"+t.id+" "+t.status+" priority "+t.priority+" — "+t.created_at).join("\n"):"No tickets found.");return;
  }
  const channel=await ctx.client.channels.fetch(ctx.channelId).catch(()=>null),ticket=channel?findTicketByChannel(channel.id):null;
  if(["claim","close","reopen","priority","reply","note","transcript","transcript-html","category","add-staff","remove-staff","snippet-use","block"].includes(sub??"")&&!ticket){await ctx.reply("Use this command inside a modmail ticket channel.");return;}
  if(sub==="category"){
   const category=args[0]??"general";
   if(!["general","technical","billing","account","other"].includes(category)){await ctx.reply("Choose general, technical, billing, account, or other.");return;}
   setTicketCategory(ticket!.id,category);await ctx.reply("Ticket category set to "+category+".");return;
  }
  if(sub==="add-staff"||sub==="remove-staff"){
   const userId=args[0]?.match(/\d{17,20}/u)?.[0];if(!userId){await ctx.reply("Select a server member.");return;}
   const target=await ctx.client.guilds.fetch(ctx.guildId).then(g=>g.members.fetch(userId)).catch(()=>null);
   if(!target){await ctx.reply("That member is not in this server.");return;}
   if(sub==="add-staff"&&!hasAccess("staff",target)){await ctx.reply("Only configured staff members and administrators can be granted ticket access.");return;}
   if(sub==="remove-staff"&&(target.id===target.guild.ownerId||target.permissions.has(PermissionFlagsBits.Administrator))){await ctx.reply("Discord does not allow channel overwrites to restrict the server owner or Administrator members.");return;}
   if(!channel?.isTextBased()||!("permissionOverwrites" in channel)){await ctx.reply("This ticket channel cannot update access.");return;}
   try{
    if(sub==="add-staff")await channel.permissionOverwrites.edit(target.id,{ViewChannel:true,SendMessages:true,ReadMessageHistory:true});
    else await channel.permissionOverwrites.edit(target.id,{ViewChannel:false,SendMessages:false,ReadMessageHistory:false});
    await ctx.reply(sub==="add-staff"?"Ticket access granted to "+target.user.tag+".":"A direct deny was applied to "+target.user.tag+" for this ticket.");
   }catch{await ctx.reply("Could not update ticket permissions. Check the bot's Manage Channels permission.");}
   return;
  }
  if(sub==="snippet-use"){
   const name=normalizeSnippetName(args[0]);if(!name){await ctx.reply("Provide a valid snippet name.");return;}
   const content=getModmailSnippet(ctx.guildId,name);if(!content){await ctx.reply("Snippet not found.");return;}
   const user=await ctx.client.users.fetch(ticket!.user_id).catch(()=>null);if(!user){await ctx.reply("Ticket user unavailable.");return;}
   try{await user.send("**Staff reply — Ticket #"+ticket!.id+"**\n"+content);storeTicketMessage(ticket!.id,ctx.userId,"outbound",content);await sendModmailLog(ctx.client,ctx.guildId,"Snippet "+name+" sent for ticket #"+ticket!.id+".");await ctx.reply("Snippet sent.");}
   catch{await ctx.reply("Could not send the snippet to the ticket user.");}
   return;
  }
  if(sub==="claim"){setTicketClaim(ticket!.id,ctx.userId);await ctx.reply("Ticket #"+ticket!.id+" claimed.");return;}
  if(sub==="close"){closeTicket(ticket!.id);await sendModmailFeedbackPrompt(ctx.client,ticket!.id,ticket!.user_id,"Your modmail ticket #"+ticket!.id+" has been closed.");await sendModmailLog(ctx.client,ctx.guildId,"Modmail ticket #"+ticket!.id+" closed by "+ctx.userId+".");await ctx.reply("Ticket #"+ticket!.id+" closed.");return;}
  if(sub==="reopen"){reopenTicket(ticket!.id);await sendModmailLog(ctx.client,ctx.guildId,"Modmail ticket #"+ticket!.id+" reopened by "+ctx.userId+".");await ctx.reply("Ticket #"+ticket!.id+" reopened.");return;}
  if(sub==="priority"){const level=Number(args[0]);if(!Number.isInteger(level)||level<0||level>2){await ctx.reply("Choose normal, high, or urgent.");return;}setTicketPriority(ticket!.id,level);await ctx.reply("Ticket priority updated.");return;}
  if(sub==="reply"){const text=args.join(" ");if(!text){await ctx.reply("Provide a reply.");return;}const user=await ctx.client.users.fetch(ticket!.user_id).catch(()=>null);if(!user){await ctx.reply("User unavailable.");return;}await user.send("**Staff reply — Ticket #"+ticket!.id+"**\n"+text);storeTicketMessage(ticket!.id,ctx.userId,"outbound",text);await ctx.reply("Reply sent.");return;}
  if(sub==="note"){const text=args.join(" ");if(!text){await ctx.reply("Provide a note.");return;}storeTicketMessage(ticket!.id,ctx.userId,"note",text);await ctx.reply("Internal note saved.");return;}
  if(sub==="transcript"||sub==="transcript-html"){
   const rows=ticketTranscript(ticket!.id);
   if(sub==="transcript"){
    const output=rows.map(r=>"["+r.created_at+"] "+r.direction+" "+r.author_id+": "+r.content).join("\n");
    if(output.length>1_000_000){await ctx.reply("Transcript exceeds the 1 MB export limit.");return;}
    await ctx.replyFile("ticket-"+ticket!.id+"-transcript.txt",output||"No messages stored.");return;
   }
   const html=buildHtmlTranscript(ticket!.id,rows);
   if(html.length>1_000_000){await ctx.reply("Transcript exceeds the 1 MB export limit.");return;}
   await ctx.replyFile("ticket-"+ticket!.id+"-transcript.html",html);return;
  }
  if(sub==="block"){const reason=args.join(" ");blockModmailUser(ctx.guildId,ticket!.user_id,ctx.userId,reason);closeTicket(ticket!.id);await sendModmailLog(ctx.client,ctx.guildId,"Modmail ticket #"+ticket!.id+" blocked by "+ctx.userId+".");await ctx.reply("User blocked from modmail and current ticket closed.");return;}
  await ctx.reply("Use modmail setup, claim, close, reopen, priority, category, reply, note, transcript, transcript-html, add-staff, remove-staff, snippet-add, snippet-remove, snippet-list, snippet-use, retention, block, unblock, or search.");
 }
};
