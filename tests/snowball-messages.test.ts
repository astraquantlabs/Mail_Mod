import {describe,expect,test} from "bun:test";
import {SNOWBALL_MESSAGES,pickSnowballMessage} from "../src/modules/snowball/messages";
describe("snowball message catalogue",()=>{
 test("contains the required hit, miss and collect message counts",()=>{expect(SNOWBALL_MESSAGES.hit).toHaveLength(30);expect(SNOWBALL_MESSAGES.miss).toHaveLength(20);expect(SNOWBALL_MESSAGES.collect).toHaveLength(10);});
 test("selects deterministic messages and clamps random values",()=>{expect(pickSnowballMessage("hit",()=>0)).toBe(SNOWBALL_MESSAGES.hit[0]!);expect(pickSnowballMessage("miss",()=>0.999999)).toBe(SNOWBALL_MESSAGES.miss[19]!);});
});
