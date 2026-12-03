import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { collectSnowballs,getSnowballStats,recordThrow,purchaseUpgrade } from "../modules/snowball/repository";
import { calculateHitChance,calculateUpgradeCost,rollSnowballHit,SNOWBALL_UPGRADES } from "../modules/snowball/engine";
const slash=new SlashCommandBuilder().setName("snowball").setDescription("Collect, throw, and upgrade snowballs.")
 .addSubcommand(s=>s.setName("collect").setDescription("Collect snowballs."))
 .addSubcommand(s=>s.setName("stats").setDescription("View your snowball stats."))
 .addSubcommand(s=>s.setName("throw").setDescription("Throw at a member.").addUserOption(o=>o.setName("user").setDescription("Target").setRequired(true)))
 .addSubcommand(s=>s.setName("upgrade").setDescription("Buy an upgrade.").addStringOption(o=>o.setName("item").setDescription("Upgrade").setRequired(true).addChoices({name:"Bigger Pockets",value:"pockets"},{name:"Snow Shovel",value:"shovel"},{name:"Aim Training",value:"aim"},{name:"Warm Mittens",value:"warmth"})));
export const snowballCommand:BotCommand={name:"snowball",description:"Collect, throw, stats, and upgrades.",access:"public",cooldownMs:2500,slash,
 async execute(ctx){if(!ctx.guildId){await ctx.reply("Use this in a server.");return;}const [sub,arg]=ctx.args;const stats=getSnowballStats(ctx.guildId,ctx.userId);
 if(sub==="collect"){const amount=collectSnowballs(ctx.guildId,ctx.userId);await ctx.reply("Collected "+amount+" snowballs. Balance: "+(stats.coins+amount));return;}
 if(sub==="stats"){await ctx.reply("Coins: "+stats.coins+" | Collected: "+stats.collected+" | Hits: "+stats.hits+" | Misses: "+stats.misses);return;}
 if(sub==="throw"){const target=arg?.match(/\d{17,20}/u)?.[0];if(!target||target===ctx.userId){await ctx.reply("Mention another member.");return;}const targetMember=await ctx.client.guilds.fetch(ctx.guildId).then(g=>g.members.fetch(target)).catch(()=>null);if(!targetMember){await ctx.reply("Target not found.");return;}const hit=rollSnowballHit(Math.random(),stats.upgrades.aim??0);recordThrow(ctx.guildId,ctx.userId,target,hit);await ctx.reply(hit?"Direct hit on <@"+target+">!":"The snowball missed <@"+target+">.");return;}
 if(sub==="upgrade"&&arg&&arg in SNOWBALL_UPGRADES){const key=arg as keyof typeof SNOWBALL_UPGRADES;const cost=calculateUpgradeCost(SNOWBALL_UPGRADES[key],stats.upgrades[key]??0);await ctx.reply(purchaseUpgrade(ctx.guildId,ctx.userId,key,cost)?"Upgrade purchased: "+key+".":"Not enough coins.");return;}
 await ctx.reply("Use snowball collect, stats, throw @member, or upgrade <item>. Chance: "+Math.round(calculateHitChance(stats.upgrades.aim??0)*100)+"%");}
};
