import {describe,expect,test} from "bun:test";
import {normalizeSnippetName} from "../src/modules/modmail/snippets";
describe("modmail snippet names",()=>{
 test("normalizes safe names",()=>expect(normalizeSnippetName("  Welcome_1 ")).toBe("welcome_1"));
 test("rejects empty, long, and unsafe names",()=>{expect(normalizeSnippetName("")).toBe(null);expect(normalizeSnippetName("bad name")).toBe(null);expect(normalizeSnippetName("x".repeat(33))).toBe(null);});
});
