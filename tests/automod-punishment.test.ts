import {describe,expect,test} from "bun:test";
import {calculateAutomodPunishment} from "../src/modules/automod/punishment";
describe("automod escalation",()=>{
 test("does not timeout below three strikes",()=>expect(calculateAutomodPunishment(2).timeoutMs).toBe(0));
 test("applies a short timeout at three strikes",()=>expect(calculateAutomodPunishment(3).timeoutMs).toBe(300_000));
 test("applies a longer timeout at five strikes",()=>expect(calculateAutomodPunishment(5).timeoutMs).toBe(1_800_000));
});
