import {describe,expect,test} from "bun:test";
import {normalizeForModeration} from "../src/modules/automod/normalize";
import {detectMessage,resetDetectionState} from "../src/modules/automod/detector";
describe("automod normalization",()=>{
 test("normalizes Unicode compatibility and zero-width characters",()=>expect(normalizeForModeration("ＦＵＣＫ\u200b")).toBe("fuck"));
 test("normalizes separator evasion",()=>expect(normalizeForModeration("f#u-c_k")).toBe("f u c k"));
 test("does not match a blocked substring inside a longer innocent word",()=>{
  resetDetectionState();const result=detectMessage({content:"classical assessment",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["ass"]}});
  expect(result.some(x=>x.rule==="blocked_term")).toBe(false);
 });
 test("detects configured exact term after obfuscation",()=>{
  resetDetectionState();const result=detectMessage({content:"b.a.d",userId:"u",guildId:"g",mentionCount:0,config:{blockedTerms:["bad"]}});
  expect(result.some(x=>x.rule==="blocked_term")).toBe(true);
 });
});
