import {describe,expect,test} from "bun:test";
import {getStringConfigList,isAutomodExempt} from "../src/modules/automod/exemptions";
describe("automod scoped exemptions",()=>{
 test("exempts only explicitly configured channels and roles",()=>{
  expect(isAutomodExempt({channelId:"c1",roleIds:["r1"],allowedChannels:["c1"],allowedRoles:[]})).toBe(true);
  expect(isAutomodExempt({channelId:"c2",roleIds:["r1"],allowedChannels:[],allowedRoles:["r1"]})).toBe(true);
  expect(isAutomodExempt({channelId:"c2",roleIds:["r2"],allowedChannels:["c1"],allowedRoles:["r1"]})).toBe(false);
 });
 test("filters malformed and duplicate config entries",()=>{
  expect(getStringConfigList({channels:["c1",null,"c1",4,""],},"channels")).toEqual(["c1"]);
  expect(getStringConfigList({channels:"c1"},"channels")).toEqual([]);
 });
});
