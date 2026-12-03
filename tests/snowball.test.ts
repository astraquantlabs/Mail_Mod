import {describe,expect,test} from "bun:test";
import {calculateHitChance,calculateUpgradeCost,rollSnowballHit} from "../src/modules/snowball/engine";
describe("snowball calculations",()=>{
 test("hit chance stays within bounds",()=>{expect(calculateHitChance(-20)).toBe(0.1);expect(calculateHitChance(100)).toBe(0.85);});
 test("upgrade cost increases with each level",()=>expect(calculateUpgradeCost(100,2)).toBe(250));
 test("hit roll uses deterministic injected random value",()=>{expect(rollSnowballHit(0.1,0)).toBe(true);expect(rollSnowballHit(0.9,0)).toBe(false);});
});
