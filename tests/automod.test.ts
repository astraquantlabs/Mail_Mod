import {describe,expect,test} from "bun:test";
import {usesFilterMode} from "../src/modules/automod/settings";
import {normalizeForModeration} from "../src/modules/automod/normalize";
import {detectSuspiciousLinks} from "../src/modules/automod/links";
import {detectMessage,resetDetectionState,type Detection} from "../src/modules/automod/detector";
describe("automod normalization",()=>{
 test("enables filter mode only when the guild config opts in",()=>{expect(usesFilterMode({automodFilterMode:true})).toBe(true);expect(usesFilterMode({})).toBe(false);});
 test("normalizes Unicode compatibility and zero-width characters",()=>expect(normalizeForModeration("ＦＵＣＫ\u200b")).toBe("fuck"));
 test("normalizes Cyrillic and Greek lookalikes",()=>expect(normalizeForModeration("аѕѕ υ")).toBe("ass u"));
 test("normalizes separator evasion",()=>expect(normalizeForModeration("f#u-c_k")).toBe("f u c k"));
 test("detects common separator and prefix evasion",()=>{for(const content of ["hifuck","f#ck","f u c k"]){resetDetectionState();expect(detectMessage({content,userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["fuck"]}}).some(x=>x.rule==="blocked_term")).toBe(true);}});
 test("does not flag a one-letter substitution as an evasion",()=>{resetDetectionState();const result=detectMessage({content:"duck",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["fuck"]}});expect(result.some(x=>x.rule==="blocked_term")).toBe(false);});
 test("does not match innocent words containing a configured substring",()=>{resetDetectionState();const result=detectMessage({content:"class assessment Scunthorpe cocktail",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["ass"]}});expect(result.some(x=>x.rule==="blocked_term")).toBe(false);});
 test("detects configured exact term after obfuscation",()=>{resetDetectionState();const result=detectMessage({content:"b.a.d",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["bad"]}});expect(result.some(x=>x.rule==="blocked_term")).toBe(true);});
 test("detects all supported Discord invite formats",()=>{for(const content of ["https://discord.gg/example","https://discord.com/invite/example","https://discordapp.com/invite/example","discord . gg / example"]){resetDetectionState();const result=detectMessage({content,userId:"u",guildId:"g",mentionCount:0});expect(result.some(x=>x.rule==="discord_invite")).toBe(true);}});
 test("flags Discord lookalike domains without fetching them",()=>expect(detectSuspiciousLinks("https://disc0rd.com/login").some(x=>x.rule==="brand_lookalike")).toBe(true));
 test("flags URL shorteners for review without auto-delete severity",()=>{const result=detectSuspiciousLinks("https://bit.ly/example");expect(result.some(x=>x.rule==="link_shortener"&&x.score<50)).toBe(true);});
 test("does not flag official Discord or GitHub domains as impersonators",()=>{expect(detectSuspiciousLinks("https://discord.com https://github.com").some(x=>x.rule==="brand_lookalike")).toBe(false);});
 test("flags direct IP and URL credential tricks",()=>{const result=detectSuspiciousLinks("https://user:pass@192.0.2.10/login");expect(result.some(x=>x.rule==="url_credentials")).toBe(true);expect(result.some(x=>x.rule==="ip_literal_url")).toBe(true);});
 test("detects near-duplicate recent messages without requiring exact equality",()=>{resetDetectionState();detectMessage({content:"this is a repeated developer announcement message",userId:"similar-user",guildId:"similar-guild",channelId:"one",mentionCount:0,now:1000});const result=detectMessage({content:"this is a repeated developer announcement messagf",userId:"similar-user",guildId:"similar-guild",channelId:"one",mentionCount:0,now:2000});expect(result.some(x=>x.rule==="similar_message")).toBe(true);});
 test("detects a message burst",()=>{resetDetectionState();let result:Detection[]=[];for(let i=0;i<8;i++)result=detectMessage({content:"message "+i,userId:"u",guildId:"g",mentionCount:0,now:1000+i*100});expect(result.some(x=>x.rule==="message_burst")).toBe(true);});
 test("flags excessive emoji spam without treating a normal emoji as spam",()=>{resetDetectionState();expect(detectMessage({content:"hello 🙂",userId:"u",guildId:"g",mentionCount:0}).some(x=>x.rule==="emoji_spam")).toBe(false);expect(detectMessage({content:"🙂".repeat(20),userId:"v",guildId:"g",mentionCount:0}).some(x=>x.rule==="emoji_spam")).toBe(true);});
 test("detects Zalgo and excessive invisible controls",()=>{resetDetectionState();expect(detectMessage({content:"a"+"\u0301".repeat(20),userId:"u",guildId:"g",mentionCount:0}).some(x=>x.rule==="zalgo_text")).toBe(true);expect(detectMessage({content:"hello"+"\u200b".repeat(5),userId:"v",guildId:"g",mentionCount:0}).some(x=>x.rule==="invisible_text")).toBe(true);});
 test("does not flag distributed ordinary diacritics as Zalgo",()=>{resetDetectionState();const text="a\u0301b\u0301c\u0301d\u0301e\u0301f\u0301g\u0301h\u0301i\u0301j\u0301k\u0301l\u0301m\u0301";expect(detectMessage({content:text,userId:"u",guildId:"g",mentionCount:0}).some(x=>x.rule==="zalgo_text")).toBe(false);});
 test("does not flag ordinary spaced RTL direction marks as invisible spam",()=>{resetDetectionState();const text="a\u200fb\u200fc\u200fd\u200fe";expect(detectMessage({content:text,userId:"u",guildId:"g",mentionCount:0}).some(x=>x.rule==="invisible_text")).toBe(false);});
 test("detects repeated content across channels separately from same-channel duplicates",()=>{resetDetectionState();detectMessage({content:"same useful message",userId:"u",guildId:"g",channelId:"one",mentionCount:0,now:1000});const finding=detectMessage({content:"same useful message",userId:"u",guildId:"g",channelId:"two",mentionCount:0,now:2000}).find(x=>x.rule==="cross_channel_duplicate");expect(finding).toBeDefined();expect(finding?.score).toBeLessThan(50);});
});
import { BUILT_IN_REVIEW_TERMS, matchesBuiltInReviewTerm } from "../src/modules/automod/wordlist";

describe("multilingual candidate wordlist", () => {
 test("ships 500+ sourced candidates across the six selected languages", () => {
  expect(Object.keys(BUILT_IN_REVIEW_TERMS).sort()).toEqual(["en", "es", "fr", "hi", "pt", "ru"]);
  expect(Object.values(BUILT_IN_REVIEW_TERMS).reduce((total, terms) => total + terms.length, 0)).toBeGreaterThanOrEqual(500);
  for (const terms of Object.values(BUILT_IN_REVIEW_TERMS)) expect(terms.length).toBeGreaterThan(0);
 });
 test("matches exact normalized words and phrases without substring collisions", () => {
  expect(matchesBuiltInReviewTerm(normalizeForModeration("mierda"))).toBe(true);
  expect(matchesBuiltInReviewTerm(normalizeForModeration("va te faire foutre"))).toBe(true);
  expect(matchesBuiltInReviewTerm(normalizeForModeration("analysis of a class project"))).toBe(false);
 });
 test("candidate terms are review-only and do not cross the automatic deletion threshold", () => {
  resetDetectionState();
  const result = detectMessage({content:"mierda",userId:"wordlist-user",guildId:"wordlist-guild",mentionCount:0});
  const finding = result.find(item => item.rule === "candidate_profanity_review");
  expect(finding?.score).toBeLessThan(50);
 });
});
