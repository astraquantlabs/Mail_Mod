import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { fetchJson } from "../modules/programming/http";
type PyPI={info:{name:string;version:string;summary:string;project_url:string;requires_python?:string|null}};
type GitHubRepo={full_name:string;description:string|null;html_url:string;stargazers_count:number;language:string|null;forks_count:number;open_issues_count:number;license?:{spdx_id:string|null}|null};
type GitHubIssue={number:number;title:string;state:string;html_url:string;user:{login:string};body:string|null;pull_request?:{url:string}};
type StackResponse={items:Array<{title:string;link:string;score:number;is_answered:boolean;answer_count:number}>};
const slash=new SlashCommandBuilder().setName("programming").setDescription("Programming resource lookups.")
 .addSubcommand(s=>s.setName("pypi").setDescription("Look up a Python package.").addStringOption(o=>o.setName("package").setDescription("Package name").setRequired(true)))
 .addSubcommand(s=>s.setName("github").setDescription("Look up a GitHub repository.").addStringOption(o=>o.setName("repo").setDescription("owner/repository").setRequired(true)))
 .addSubcommand(s=>s.setName("github-issue").setDescription("Look up a GitHub issue.").addStringOption(o=>o.setName("repo").setDescription("owner/repository").setRequired(true)).addIntegerOption(o=>o.setName("number").setDescription("Issue number").setMinValue(1).setRequired(true)))
 .addSubcommand(s=>s.setName("github-pr").setDescription("Look up a GitHub pull request.").addStringOption(o=>o.setName("repo").setDescription("owner/repository").setRequired(true)).addIntegerOption(o=>o.setName("number").setDescription("PR number").setMinValue(1).setRequired(true)))
 .addSubcommand(s=>s.setName("stackoverflow").setDescription("Search Stack Overflow.").addStringOption(o=>o.setName("query").setDescription("Search query").setRequired(true)))
 .addSubcommand(s=>s.setName("charinfo").setDescription("Inspect a Unicode character.").addStringOption(o=>o.setName("text").setDescription("One character").setRequired(true)))
 .addSubcommand(s=>s.setName("snowflake").setDescription("Decode a Discord snowflake ID.").addStringOption(o=>o.setName("id").setDescription("Discord snowflake").setRequired(true)));
function decodeSnowflake(value:string):string{
 if(!/^\d{17,20}$/u.test(value))throw new Error("Provide a valid Discord snowflake ID.");
 const id=BigInt(value),timestamp=Number(id>>22n)+1_420_070_400_000;
 const worker=Number((id&0x3E0000n)>>17n),processId=Number((id&0x1F000n)>>12n),increment=Number(id&0xFFFn);
 return "Created: "+new Date(timestamp).toISOString()+"\nWorker: "+worker+" | Process: "+processId+" | Increment: "+increment;
}
export function parseRepo(value:string):string{
 const parts=value.split("/");
 if(parts.length!==2)throw new Error("Use owner/repository.");
 const[owner,repository]=parts;
 if(!owner||!repository||owner==="."||owner===".."||repository==="."||repository===".."||
   !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/u.test(owner)||
   !/^[A-Za-z0-9_.-]{1,100}$/u.test(repository))throw new Error("Use a valid owner/repository slug.");
 return owner+"/"+repository;
}

export const programmingCommand:BotCommand={
 name:"programming",description:"PyPI, GitHub, Stack Overflow, Unicode, and Discord snowflake tools.",aliases:["dev"],access:"public",slash,
 async execute(ctx){
  const [sub,...rest]=ctx.args;const query=rest.join(" ").trim();
  try{
   if(sub==="pypi"){const p=await fetchJson<PyPI>("https://pypi.org/pypi/"+encodeURIComponent(query)+"/json");await ctx.reply(p.info.name+" "+p.info.version+"\n"+p.info.summary+"\n"+p.info.project_url);return;}
   if(sub==="github"){const repo=parseRepo(query),r=await fetchJson<GitHubRepo>("https://api.github.com/repos/"+repo);await ctx.reply(r.full_name+"\n"+(r.description??"No description")+"\n★ "+r.stargazers_count+" | Forks "+r.forks_count+" | Open issues "+r.open_issues_count+" | "+(r.language??"Unknown")+"\nLicense: "+(r.license?.spdx_id??"Unknown")+"\n"+r.html_url);return;}
   if(sub==="github-issue"||sub==="github-pr"){const repo=parseRepo(rest[0]??""),number=Number(rest[1]);if(!Number.isSafeInteger(number)||number<1)throw new Error("Provide a valid issue or PR number.");const endpoint=sub==="github-pr"?"pulls":"issues";const item=await fetchJson<GitHubIssue>("https://api.github.com/repos/"+repo+"/"+endpoint+"/"+number);await ctx.reply("#"+item.number+" "+item.title+" ("+item.state+")\nBy "+item.user.login+"\n"+(item.body??"No description").slice(0,900)+"\n"+item.html_url);return;}
   if(sub==="stackoverflow"){const r=await fetchJson<StackResponse>("https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&pagesize=5&q="+encodeURIComponent(query));await ctx.reply(r.items.slice(0,5).map(x=>x.title+" ("+x.score+" votes, "+(x.is_answered?"answered":"unanswered")+")\n"+x.link).join("\n\n")||"No results.");return;}
   if(sub==="charinfo"){const chars=[...query];if(chars.length!==1)throw new Error("Provide exactly one Unicode character.");const char=chars[0]!,cp=char.codePointAt(0)!;await ctx.reply("Character: "+char+"\nCode point: U+"+cp.toString(16).toUpperCase().padStart(4,"0")+"\nUTF-16 units: "+char.length);return;}
   if(sub==="snowflake"){await ctx.reply(decodeSnowflake(query));return;}
   await ctx.reply("Use programming pypi, github, github-issue, github-pr, stackoverflow, charinfo, or snowflake.");
  }catch(error){await ctx.reply(error instanceof Error?error.message:"Lookup failed.");}
 }
};
