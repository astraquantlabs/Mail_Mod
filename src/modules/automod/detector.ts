import { normalizeForModeration } from "./normalize";
import { detectSuspiciousLinks } from "./links";
export type Detection={rule:string;score:number;reason:string};
export type AutomodConfig={blockedTerms:string[];inviteProtection:boolean;mentionLimit:number;capsRatio:number;duplicateWindowMs:number;burstLimit:number;burstWindowMs:number};
const recent=new Map<string,{text:string;at:number}>(),bursts=new Map<string,number[]>();
const DEFAULTS:AutomodConfig={blockedTerms:[],inviteProtection:true,mentionLimit:6,capsRatio:0.82,duplicateWindowMs:12_000,burstLimit:7,burstWindowMs:8_000};
function compactRuns(normalized:string):string[]{const tokens=normalized.split(" ").filter(Boolean),runs:string[]=[];let singles="";for(const token of tokens){if([...token].length<=2)singles+=token;else{if(singles){runs.push(singles);singles="";}runs.push(token);}}if(singles)runs.push(singles);return runs;}
function missingOneCharacter(candidate:string,expected:string):boolean{
 if(expected.length!==candidate.length+1)return false;
 let i=0,j=0,skipped=false;
 while(i<candidate.length&&j<expected.length){if(candidate[i]===expected[j]){i++;j++;continue;}if(skipped)return false;skipped=true;j++;}
 return true;
}
function matchesBlockedTerm(content:string,term:string):boolean{
 const needle=normalizeForModeration(term);if(!needle)return false;
 if((" "+content+" ").includes(" "+needle+" "))return true;
 const compact=needle.replace(/\s+/gu,"");
 return compactRuns(content).some(token=>token===compact||(compact.length>=4&&token.startsWith("hi"+compact))||(compact.length>=4&&missingOneCharacter(token,compact)));
}
export function detectMessage(input:{content:string;userId:string;guildId:string;mentionCount:number;now?:number;config?:Partial<AutomodConfig>}):Detection[]{
 const config={...DEFAULTS,...input.config},now=input.now??Date.now(),content=input.content,normalized=normalizeForModeration(content),findings:Detection[]=[];
 if(config.blockedTerms.some(term=>matchesBlockedTerm(normalized,term)))findings.push({rule:"blocked_term",score:90,reason:"A configured blocked term matched."});
 const compactLink=content.toLowerCase().replace(/[\s()[\].]/gu,"");
 if(config.inviteProtection&&/(?:discordgg\/|discordappcom\/invite\/)/u.test(compactLink))findings.push({rule:"discord_invite",score:65,reason:"Discord invite links are disabled here."});
 if(input.mentionCount>config.mentionLimit)findings.push({rule:"mass_mentions",score:80,reason:"Mention limit exceeded."});
 const letters=[...content].filter(char=>/\p{L}/u.test(char)),upper=letters.filter(char=>char===char.toUpperCase()&&char!==char.toLowerCase()).length;
 if(letters.length>=16&&upper/letters.length>=config.capsRatio)findings.push({rule:"excessive_caps",score:30,reason:"Excessive capital letters."});
 const key=input.guildId+":"+input.userId,previous=recent.get(key);
 if(previous&&now-previous.at<=config.duplicateWindowMs&&previous.text===normalized&&normalized.length>=8)findings.push({rule:"duplicate_message",score:55,reason:"Repeated message detected."});
 recent.set(key,{text:normalized,at:now});
 const times=(bursts.get(key)??[]).filter(time=>now-time<config.burstWindowMs);times.push(now);bursts.set(key,times);
 if(times.length>config.burstLimit)findings.push({rule:"message_burst",score:60,reason:"Message rate limit exceeded."});
 if(recent.size>5_000||bursts.size>5_000){for(const[id,entry]of recent)if(now-entry.at>config.duplicateWindowMs*2)recent.delete(id);for(const[id,timesForUser]of bursts)if(!timesForUser.length||now-timesForUser[timesForUser.length-1]!>config.burstWindowMs*2)bursts.delete(id);while(recent.size>5_000)recent.delete(recent.keys().next().value as string);while(bursts.size>5_000)bursts.delete(bursts.keys().next().value as string);}
 return findings;
}
export function resetDetectionState():void{recent.clear();bursts.clear();}
