import { normalizeForModeration } from "./normalize";
export type Detection={rule:string;score:number;reason:string};
export type AutomodConfig={blockedTerms:string[];inviteProtection:boolean;mentionLimit:number;capsRatio:number;duplicateWindowMs:number};
const recent=new Map<string,{text:string;at:number}>();
const DEFAULTS:AutomodConfig={blockedTerms:[],inviteProtection:true,mentionLimit:6,capsRatio:0.82,duplicateWindowMs:12_000};
function compactRuns(normalized:string):string[]{
 const tokens=normalized.split(" ").filter(Boolean),runs:string[]=[];let singles="";
 for(const token of tokens){if([...token].length===1){singles+=token;}else{if(singles){runs.push(singles);singles="";}runs.push(token);}}
 if(singles)runs.push(singles);return runs;
}
function withinOneEdit(a:string,b:string):boolean{
 if(Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,diff=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++diff>1)return false;if(a.length>b.length)i++;else if(b.length>a.length)j++;else{i++;j++;}}
 return diff+(i<a.length?1:0)+(j<b.length?1:0)<=1;
}
function matchesBlockedTerm(content:string,term:string):boolean{
 const needle=normalizeForModeration(term);if(!needle)return false;
 if((" "+content+" ").includes(" "+needle+" "))return true;
 const compactNeedle=needle.replace(/\s+/gu,"");
 return compactRuns(content).some(token=>token===compactNeedle||
  (compactNeedle.length>=4&&token.startsWith("hi"+compactNeedle))||
  (compactNeedle.length>=4&&withinOneEdit(token,compactNeedle)));
}
export function detectMessage(input:{content:string;userId:string;guildId:string;mentionCount:number;now?:number;config?:Partial<AutomodConfig>}):Detection[]{
 const config={...DEFAULTS,...input.config},now=input.now??Date.now(),content=input.content,normalized=normalizeForModeration(content);
 const findings:Detection[]=[];
 if(config.blockedTerms.some(term=>matchesBlockedTerm(normalized,term)))findings.push({rule:"blocked_term",score:90,reason:"A configured blocked term matched."});
 if(config.inviteProtection&&/(?:discord\.gg\/|discord(?:app)?\.com\/invite\/)/iu.test(content.replace(/[.\s()[\]]/gu,"")))findings.push({rule:"discord_invite",score:65,reason:"Discord invite links are disabled here."});
 if(input.mentionCount>config.mentionLimit)findings.push({rule:"mass_mentions",score:80,reason:"Mention limit exceeded."});
 const letters=[...content].filter(char=>/\p{L}/u.test(char)),upper=letters.filter(char=>char===char.toUpperCase()&&char!==char.toLowerCase()).length;
 if(letters.length>=16&&upper/letters.length>=config.capsRatio)findings.push({rule:"excessive_caps",score:30,reason:"Excessive capital letters."});
 const key=input.guildId+":"+input.userId,previous=recent.get(key);
 if(previous&&now-previous.at<=config.duplicateWindowMs&&previous.text===normalized&&normalized.length>=8)findings.push({rule:"duplicate_message",score:55,reason:"Repeated message detected."});
 recent.set(key,{text:normalized,at:now});
 if(recent.size>5_000){for(const[id,entry]of recent)if(now-entry.at>config.duplicateWindowMs*2)recent.delete(id);while(recent.size>5_000)recent.delete(recent.keys().next().value as string);}
 return findings;
}
export function resetDetectionState():void{recent.clear();}
