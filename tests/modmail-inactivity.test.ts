import {describe,expect,test} from "bun:test";
import {getInactivityAction} from "../src/modules/modmail/inactivity-policy";
const DAY=24*60*60*1000;
describe("modmail inactivity policy",()=>{
 test("does nothing before three days",()=>expect(getInactivityAction(0,3*DAY-1)).toBe(null));
 test("warns at three days",()=>expect(getInactivityAction(0,3*DAY)).toBe("warn"));
 test("closes at four days",()=>expect(getInactivityAction(0,4*DAY)).toBe("close"));
});
