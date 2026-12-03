import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { fetchJson } from "../modules/programming/http";
type PyPI={info:{name:string;version:string;summary:string;project_url:string;requires_python?:string|null}};
type GitHubRepo={full_name:string;description:string|null;html_url:string;stargazers_count:number;language:string|null;forks_count:number};
type StackResponse={items:Array<{title:string;link:string;score:number;is_answered:boolean;answer_count:number}>};
const slash=new SlashCommandBuilder().setName("programming").setDescription("Programming resource lookups.")
 .addSubcommand(s=>s.setName("pypi").setDescription("Look up a Python package.").addStringOption(o=>o.setName("package").setDescription("Package name").setRequired(true)))
 .addSubcommand(s=>s.setName("github").setDescription("Look up a GitHub repository.").addStringOption(o=>o.setName("repo").setDescription("owner/repository").setRequired(true)))
 .addSubcommand(s=>s.setName("stackoverflow").setDescription("Search Stack Overflow.").addStringOption(o=>o.setName("query").setDescription("Search query").setRequired(true)))
 .addSubcommand(s=>s.setName("charinfo").setDescription("Inspect a Unicode character.").addStringOption(o=>o.setName("text").setDescription("One character").setRequired(true)));
export const programmingCommand:BotCommand={
 name:"programming",description:"PyPI, GitHub, Stack Overflow, and Unicode tools.",aliases:["dev"],access:"public",slash,
 async execute(ctx){
  const [sub,...rest]=ctx.args;const query=rest.join(" ").trim();
  try{
   if(sub==="pypi"){const p=await fetchJson<PyPI>("https://pypi.org/pypi/"+encodeURIComponent(query)+"/json");await ctx.reply(p.info.name+" "+p.info.version+"\n"+p.info.summary+"\n"+p.info.project_url);return;}
   if(sub==="github"){if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(query)){await ctx.reply("Use owner/repository.");return;}const r=await fetchJson<GitHubRepo>("https://api.github.com/repos/"+query);await ctx.reply(r.full_name+"\n"+(r.description??"No description")+"\n★ "+r.stargazers_count+" | Forks "+r.forks_count+" | "+(r.language??"Unknown")+"\n"+r.html_url);return;}
   if(sub==="stackoverflow"){const q=encodeURIComponent(query);const r=await fetchJson<StackResponse>("https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&pagesize=5&q="+q);await ctx.reply(r.items.slice(0,5).map(x=>x.title+" ("+x.score+" votes, "+(x.is_answered?"answered":"unanswered")+")\n"+x.link).join("\n\n")||"No results.");return;}
   if(sub==="charinfo"){const chars=[...query];if(chars.length!==1){await ctx.reply("Provide exactly one Unicode character.");return;}const cp=chars[0]!.codePointAt(0)!;await ctx.reply("Character: "+chars[0]+"\nCode point: U+"+cp.toString(16).toUpperCase().padStart(4,"0")+"\nName: "+(cp<=0xFFFF?"U+"+cp.toString(16).toUpperCase():"Unicode code point")+"\nUTF-16 units: "+chars[0]!.length);return;}
   await ctx.reply("Use programming pypi <package>, github <owner/repo>, stackoverflow <query>, or charinfo <character>.");
  }catch(error){await ctx.reply(error instanceof Error?error.message:"Lookup failed.");}
 }
};
