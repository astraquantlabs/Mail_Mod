import {describe,expect,test} from "bun:test";
import {clearApiCache,fetchJson} from "../src/modules/programming/http";
describe("programming API client",()=>{
 test("rejects non-HTTPS endpoints",async()=>{await expect(fetchJson("http://example.com")).rejects.toThrow("Only HTTPS");});
 test("caches successful JSON responses",async()=>{
  clearApiCache();let calls=0;
  const fakeFetch=async()=>{calls++;return new Response(JSON.stringify({value:42}),{status:200,headers:{"content-type":"application/json"}});};
  const first=await fetchJson<{value:number}>("https://api.example.test/data",500,fakeFetch as typeof fetch);
  const second=await fetchJson<{value:number}>("https://api.example.test/data",500,fakeFetch as typeof fetch);
  expect(first.value).toBe(42);expect(second.value).toBe(42);expect(calls).toBe(1);clearApiCache();
 });
 test("rejects oversized API responses",async()=>{
  clearApiCache();const fakeFetch=async()=>new Response("x".repeat(500_001),{status:200});
  await expect(fetchJson("https://api.example.test/large",500,fakeFetch as typeof fetch)).rejects.toThrow("too large");
 });
});
