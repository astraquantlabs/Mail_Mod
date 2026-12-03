import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { addAllowlistEntry,removeAllowlistEntry } from "../database/repositories/security";
import { setSecurityMode } from "../database/repositories/guild-settings";
const slash=new SlashCommandBuilder().setName("security").setDescription("Manage security settings and trust lists.")
 .addSubcommand(s=>s.setName("trust-admin").setDescription("Trust an administrator for anti-nuke.").addUserOption(o=>o.setName("user").setDescription("Trusted administrator").setRequired(true)))
 .addSubcommand(s=>s.setName("untrust-admin").setDescription("Remove an anti-nuke trusted administrator.").addUserOption(o=>o.setName("user").setDescription("Administrator").setRequired(true)))
 .addSubcommand(s=>s.setName("allow-automod").setDescription("Exempt a user from automod.").addUserOption(o=>o.setName("user").setDescription("User").setRequired(true)))
 .addSubcommand(s=>s.setName("remove-automod").setDescription("Remove a user automod exemption.").addUserOption(o=>o.setName("user").setDescription("User").setRequired(true)))
 .addSubcommand(s=>s.setName("mode").setDescription("Set anti-nuke sensitivity.").addStringOption(o=>o.setName("value").setDescription("Security mode").setRequired(true).addChoices({name:"Off",value:"off"},{name:"Balanced",value:"balanced"},{name:"Strict",value:"strict"})));
export const securityCommand:BotCommand={name:"security",description:"Manage anti-nuke trusted administrators and automod exemptions.",access:"admin",slash,
 async execute(ctx){if(!ctx.guildId){await ctx.reply("Use this in a server.");return;}const[sub,value]=ctx.args;
 if(sub==="mode"&&["off","balanced","strict"].includes(value??"")){setSecurityMode(ctx.guildId,value as "off"|"balanced"|"strict");await ctx.reply("Anti-nuke mode set to "+value+".");return;}
 if(!value||!/\d{17,20}/u.test(value)){await ctx.reply("Select a valid user.");return;}
 if(sub==="trust-admin"){addAllowlistEntry(ctx.guildId,"trusted_admin",value);await ctx.reply("Administrator added to the anti-nuke trust list. Only trust accounts with strong security.");return;}
 if(sub==="untrust-admin"){removeAllowlistEntry(ctx.guildId,"trusted_admin",value);await ctx.reply("Administrator removed from the trust list.");return;}
 if(sub==="allow-automod"){addAllowlistEntry(ctx.guildId,"automod_user",value);await ctx.reply("User exempted from automod.");return;}
 if(sub==="remove-automod"){removeAllowlistEntry(ctx.guildId,"automod_user",value);await ctx.reply("Automod exemption removed.");return;}
 await ctx.reply("Use security trust-admin, untrust-admin, allow-automod, remove-automod, or mode.");
}
};
