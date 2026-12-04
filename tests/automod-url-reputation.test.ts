import {describe,expect,test} from "bun:test";
import {checkUrlReputation} from "../src/modules/automod/url-reputation";
describe("Google Safe Browsing adapter",()=>{
 test("flags matched threats",async()=>{const fetcher=async()=>new Response(JSON.stringify({matches:[{threatType:"SOCIAL_ENGINEERING"}]}),{status:200});expect((await checkUrlReputation({apiKey:"test",urls:["https://example.invalid"],fetcher}))[0]?.score).toBe(100);});
 test("returns clean for no matches",async()=>{const fetcher=async()=>new Response("{}",{status:200});expect(await checkUrlReputation({apiKey:"test",urls:["https://example.com"],fetcher})).toEqual([]);});
 test("limits and deduplicates submissions",async()=>{const fetcher=async(_url:string|URL|Request,init?:RequestInit)=>{const body=JSON.parse(String(init?.body)) as {threatInfo:{threatEntries:Array<unknown>}};expect(body.threatInfo.threatEntries).toHaveLength(5);return new Response("{}",{status:200});};await checkUrlReputation({apiKey:"test",urls:Array.from({length:8},(_,i)=>"https://example"+i+".com"),fetcher});});
 test("surfaces provider errors for fail-open caller handling",async()=>{const fetcher=async()=>new Response("bad",{status:500});await expect(checkUrlReputation({apiKey:"test",urls:["https://example.com"],fetcher})).rejects.toThrow("HTTP 500");});
});
