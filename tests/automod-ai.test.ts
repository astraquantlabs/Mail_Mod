import {describe,expect,test} from "bun:test";
import {moderateWithOpenAI} from "../src/modules/automod/ai-moderation";
describe("OpenAI moderation adapter",()=>{
 test("accepts clean result",async()=>{const fetcher=async()=>new Response(JSON.stringify({results:[{flagged:false}]}),{status:200});expect(await moderateWithOpenAI({apiKey:"test",text:"hello",fetcher})).toEqual([]);});
 test("returns a finding when provider flags content",async()=>{const fetcher=async()=>new Response(JSON.stringify({results:[{flagged:true,categories:{harassment:true}}]}),{status:200});expect((await moderateWithOpenAI({apiKey:"test",text:"sample",fetcher}))[0]?.score).toBe(45);});
 test("surfaces provider errors for caller fail-open handling",async()=>{const fetcher=async()=>new Response("unavailable",{status:503});await expect(moderateWithOpenAI({apiKey:"test",text:"sample",fetcher})).rejects.toThrow("HTTP 503");});
});
