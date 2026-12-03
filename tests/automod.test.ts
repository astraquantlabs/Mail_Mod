import {describe,expect,test} from "bun:test";
import {normalizeForModeration} from "../src/modules/automod/normalize";
import {detectSuspiciousLinks} from "../src/modules/automod/links";
import {detectMessage,resetDetectionState,type Detection} from "../src/modules/automod/detector";
describe("automod normalization",()=>{
 test("normalizes Unicode compatibility and zero-width characters",()=>expect(normalizeForModeration("ＦＵＣＫ\u200b")).toBe("fuck"));
 test("normalizes Cyrillic and Greek lookalikes",()=>expect(normalizeForModeration("аѕѕ υ")).toBe("ass u"));
 test("normalizes separator evasion",()=>expect(normalizeForModeration("f#u-c_k")).toBe("f u c k"));
 test("detects common separator and prefix evasion",()=>{for(const content of ["hifuck","f#ck","f u c k"]){resetDetectionState();expect(detectMessage({content,userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["fuck"]}}).some(x=>x.rule==="blocked_term")).toBe(true);}});
 test("does not flag a one-letter substitution as an evasion",()=>{resetDetectionState();const result=detectMessage({content:"duck",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["fuck"]}});expect(result.some(x=>x.rule==="blocked_term")).toBe(false);});
 test("does not match innocent words containing a configured substring",()=>{resetDetectionState();const result=detectMessage({content:"class assessment Scunthorpe cocktail",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["ass"]}});expect(result.some(x=>x.rule==="blocked_term")).toBe(false);});
 test("detects configured exact term after obfuscation",()=>{resetDetectionState();const result=detectMessage({content:"b.a.d",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["bad"]}});expect(result.some(x=>x.rule==="blocked_term")).toBe(true);});
 test("detects invite links with obfuscated dots",()=>{resetDetectionState();const result=detectMessage({content:"discord . gg / example",userId:"u",guildId:"g",mentionCount:0});expect(result.some(x=>x.rule==="discord_invite")).toBe(true);});
 test("flags Discord lookalike domains without fetching them",()=>expect(detectSuspiciousLinks("https://disc0rd.com/login").some(x=>x.rule==="brand_lookalike")).toBe(true));
 test("flags URL shorteners for review without auto-delete severity",()=>{const result=detectSuspiciousLinks("https://bit.ly/example");expect(result.some(x=>x.rule==="link_shortener"&&x.score<50)).toBe(true);});
 test("does not flag official Discord or GitHub domains as impersonators",()=>{expect(detectSuspiciousLinks("https://discord.com https://github.com").some(x=>x.rule==="brand_lookalike")).toBe(false);});
 test("flags direct IP and URL credential tricks",()=>{const result=detectSuspiciousLinks("https://user:pass@192.0.2.10/login");expect(result.some(x=>x.rule==="url_credentials")).toBe(true);expect(result.some(x=>x.rule==="ip_literal_url")).toBe(true);});
 test("detects a message burst",()=>{resetDetectionState();let result:Detection[]=[];for(let i=0;i<8;i++)result=detectMessage({content:"message "+i,userId:"u",guildId:"g",mentionCount:0,now:1000+i*100});expect(result.some(x=>x.rule==="message_burst")).toBe(true);});
});
