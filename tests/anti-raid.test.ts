import {describe,expect,test} from "bun:test";
import {clearRaidState,recordJoin} from "../src/modules/security/raid-detector";
describe("anti-raid join detector",()=>{
 test("triggers after configured join threshold",()=>{clearRaidState();for(let i=0;i<7;i++)expect(recordJoin("g",1000+i*100,8).triggered).toBe(false);expect(recordJoin("g",1800,8).triggered).toBe(true);});
 test("does not trigger on joins outside the rolling window",()=>{clearRaidState();recordJoin("g",1000,3);recordJoin("g",2000,3);expect(recordJoin("g",20_000,3).triggered).toBe(false);});
 test("raid mode remains active for five minutes",()=>{clearRaidState();for(let i=0;i<8;i++)recordJoin("g",1000+i,8);expect(recordJoin("g",2000,8).active).toBe(true);expect(recordJoin("g",302_000,8).active).toBe(false);});
});
