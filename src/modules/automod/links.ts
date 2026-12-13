import { isIP } from "node:net";
export type LinkFinding={rule:string;score:number;reason:string};
const SHORTENERS=new Set(["bit.ly","tinyurl.com","t.co","is.gd","cutt.ly","rebrand.ly","shorturl.at","rb.gy","lnkd.in"]);
const TRUSTED_BRANDS:Record<string,string[]>={discord:["discord.com","discord.gg","discordapp.com"],steam:["steampowered.com","steamcommunity.com"],roblox:["roblox.com"]};
function distance(left:string,right:string):number{
 const previous=Array.from({length:right.length+1},(_,index)=>index);
 for(let i=1;i<=left.length;i++){
  let diagonal=previous[0]!;previous[0]=i;
  for(let j=1;j<=right.length;j++){const above=previous[j]!;previous[j]=Math.min(previous[j]!+1,previous[j-1]!+1,diagonal+(left[i-1]===right[j-1]?0:1));diagonal=above;}
 }
 return previous[right.length]!;
}
export function extractUrls(content:string):string[]{
 return (content.match(/(?:https?:\/\/|www\.)[^\s<>{}]+/giu)??[]).map(value=>value.replace(/[.,!?;:)\]]+$/u,""));
}
function isTrustedHost(host:string,domains:string[]):boolean{return domains.some(domain=>host===domain||host.endsWith("."+domain));}
export function detectSuspiciousLinks(content:string,blockInvites=true):LinkFinding[]{
 const findings:LinkFinding[]=[];
 const compact=content.toLowerCase().replace(/[\s()[\].]/gu,"");
 if(blockInvites&&/(?:discordgg\/|discordcom\/invite\/|discordappcom\/invite\/)/u.test(compact))findings.push({rule:"discord_invite",score:65,reason:"Discord invite links are disabled here."});
 for(const raw of extractUrls(content)){
  let url:URL;try{url=new URL(raw.startsWith("www.")?"https://"+raw:raw);}catch{continue;}
  const host=url.hostname.toLowerCase();
  if(!host)continue;
  if(url.username||url.password)findings.push({rule:"url_credentials",score:80,reason:"URL contains embedded credentials."});
  if(isIP(host))findings.push({rule:"ip_literal_url",score:65,reason:"URL uses a direct IP address instead of a domain."});
  if(host.split(".").some(label=>label.startsWith("xn--")))findings.push({rule:"punycode_domain",score:40,reason:"URL contains an internationalized punycode domain; verify it carefully."});
  if(SHORTENERS.has(host))findings.push({rule:"link_shortener",score:35,reason:"Shortened links hide their final destination."});
  for(const [brand,domains] of Object.entries(TRUSTED_BRANDS)){
   if(isTrustedHost(host,domains))continue;
   const labels=host.split(".");
   if(labels.some(label=>label.includes(brand)||distance(label,brand)===1)){
    findings.push({rule:"brand_lookalike",score:85,reason:"Domain may impersonate "+brand+". Check the destination before opening."});
    break;
   }
  }
  if(url.protocol!=="https:")findings.push({rule:"unencrypted_url",score:25,reason:"Link does not use HTTPS."});
 }
 return findings;
}
