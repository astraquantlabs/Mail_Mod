import { normalizeForModeration } from "./normalize";
import { matchesBuiltInReviewTerm } from "./wordlist";
import { detectSuspiciousLinks } from "./links";
export type Detection={rule:string;score:number;reason:string};
export type AutomodConfig={
 blockedTerms:string[];inviteProtection:boolean;mentionLimit:number;capsRatio:number;
 duplicateWindowMs:number;burstLimit:number;burstWindowMs:number;emojiLimit:number;
 combiningMarkLimit:number;invisibleCharLimit:number;crossChannelWindowMs:number;
};
type RecentEntry={text:string;at:number;channelId:string};
const recent=new Map<string,RecentEntry>(),bursts=new Map<string,number[]>();
const DEFAULTS:AutomodConfig={
 blockedTerms:[],inviteProtection:true,mentionLimit:6,capsRatio:0.82,duplicateWindowMs:12_000,
 burstLimit:7,burstWindowMs:8_000,emojiLimit:14,combiningMarkLimit:12,invisibleCharLimit:3,crossChannelWindowMs:8_000,
};
function compactRuns(normalized:string):string[]{
 const tokens=normalized.split(" ").filter(Boolean),runs:string[]=[];let singles="";
 for(const token of tokens){if([...token].length<=2)singles+=token;else{if(singles){runs.push(singles);singles="";}runs.push(token);}}
 if(singles)runs.push(singles);return runs;
}
function missingOneCharacter(candidate:string,expected:string):boolean{
 if(expected.length!==candidate.length+1)return false;
 let i=0,j=0,skipped=false;
 while(i<candidate.length&&j<expected.length){if(candidate[i]===expected[j]){i++;j++;continue;}if(skipped)return false;skipped=true;j++;}
 return true;
}
function similarityRatio(left: string, right: string): number {
  if (left === right) return 1;
  if (Math.abs(left.length - right.length) > Math.max(left.length, right.length) * 0.1) return 0;
  if (Math.max(left.length, right.length) > 1_000 || left.length < 3 || right.length < 3) return 0;
  const counts = new Map<string, number>();
  for (let index = 0; index < left.length - 1; index++) {
    const pair = left.slice(index, index + 2);
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  let matches = 0;
  for (let index = 0; index < right.length - 1; index++) {
    const pair = right.slice(index, index + 2);
    const count = counts.get(pair) ?? 0;
    if (count > 0) { matches++; counts.set(pair, count - 1); }
  }
  return (2 * matches) / (left.length + right.length - 2);
}
function matchesBlockedTerm(content:string,term:string):boolean{
 const needle=normalizeForModeration(term);if(!needle)return false;
 if((" "+content+" ").includes(" "+needle+" "))return true;
 const compact=needle.replace(/\s+/gu,"");
 return compactRuns(content).some(token=>token===compact||(compact.length>=4&&token.startsWith("hi"+compact))||(compact.length>=4&&missingOneCharacter(token,compact)));
}
export function detectMessage(input:{
 content:string;userId:string;guildId:string;mentionCount:number;channelId?:string;now?:number;config?:Partial<AutomodConfig>;
}):Detection[]{
 const config={...DEFAULTS,...input.config},now=input.now??Date.now(),content=input.content;
 const normalized=normalizeForModeration(content),findings:Detection[]=[];
 if(config.blockedTerms.some(term=>matchesBlockedTerm(normalized,term)))findings.push({rule:"blocked_term",score:90,reason:"A configured blocked term matched."});
 if(matchesBuiltInReviewTerm(normalized))findings.push({rule:"candidate_profanity_review",score:35,reason:"A community-sourced candidate term matched; review only, never auto-punish."});
 findings.push(...detectSuspiciousLinks(content,config.inviteProtection));
 if(input.mentionCount>config.mentionLimit)findings.push({rule:"mass_mentions",score:80,reason:"Mention limit exceeded."});
 const letters=[...content].filter(char=>/\p{L}/u.test(char)),upper=letters.filter(char=>char===char.toUpperCase()&&char!==char.toLowerCase()).length;
 if(letters.length>=16&&upper/letters.length>=config.capsRatio)findings.push({rule:"excessive_caps",score:30,reason:"Excessive capital letters."});
 const emojiCount=[...content.matchAll(/\p{Extended_Pictographic}/gu)].length;
 if(emojiCount>config.emojiLimit)findings.push({rule:"emoji_spam",score:35,reason:"Excessive emoji density."});
 let combiningMarks=0,currentMarkRun=0,maxMarkRun=0;
 for(const char of content){
  if(/\p{M}/u.test(char)){combiningMarks++;currentMarkRun++;maxMarkRun=Math.max(maxMarkRun,currentMarkRun);}
  else currentMarkRun=0;
 }
 // Require a long consecutive mark run so ordinary diacritics in multilingual text are not punished.
 if(combiningMarks>config.combiningMarkLimit&&maxMarkRun>=6)
  findings.push({rule:"zalgo_text",score:60,reason:"Excessive consecutive combining marks may be used to disrupt readability."});
 let invisibleCount=0,currentInvisibleRun=0,maxInvisibleRun=0;
 for(const char of content){
  if(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/u.test(char)){invisibleCount++;currentInvisibleRun++;maxInvisibleRun=Math.max(maxInvisibleRun,currentInvisibleRun);}
  else currentInvisibleRun=0;
 }
 if(invisibleCount>config.invisibleCharLimit&&(maxInvisibleRun>=3||invisibleCount>=8))
  findings.push({rule:"invisible_text",score:55,reason:"Excessive invisible or directional control characters."});
 const key=input.guildId+":"+input.userId,previous=recent.get(key);
 if(previous&&now-previous.at<=config.duplicateWindowMs&&normalized.length>=8){
  const ratio=similarityRatio(previous.text,normalized);
  if(ratio>=0.9){
   if(input.channelId&&previous.channelId&&input.channelId!==previous.channelId&&now-previous.at<=config.crossChannelWindowMs)
    findings.push({rule:"cross_channel_duplicate",score:35,reason:"Very similar content was posted across channels."});
   else if(ratio===1) findings.push({rule:"duplicate_message",score:55,reason:"Repeated message detected."});
   else findings.push({rule:"similar_message",score:45,reason:"A near-duplicate recent message was detected."});
  }
 }
 recent.set(key,{text:normalized,at:now,channelId:input.channelId??""});
 const times=(bursts.get(key)??[]).filter(time=>now-time<config.burstWindowMs);times.push(now);bursts.set(key,times);
 if(times.length>config.burstLimit)findings.push({rule:"message_burst",score:60,reason:"Message rate limit exceeded."});
 if(recent.size>5_000||bursts.size>5_000){
  for(const[id,entry]of recent)if(now-entry.at>Math.max(config.duplicateWindowMs,config.crossChannelWindowMs)*2)recent.delete(id);
  for(const[id,timesForUser]of bursts)if(!timesForUser.length||now-timesForUser[timesForUser.length-1]!>config.burstWindowMs*2)bursts.delete(id);
  while(recent.size>5_000)recent.delete(recent.keys().next().value as string);
  while(bursts.size>5_000)bursts.delete(bursts.keys().next().value as string);
 }
 return findings;
}
export function resetDetectionState():void{recent.clear();bursts.clear();}
