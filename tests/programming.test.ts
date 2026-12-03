import {describe,expect,test} from "bun:test";
import {parseRepo} from "../src/commands/programming";
describe("GitHub repository slug validation",()=>{
 test("accepts a normal owner/repository path",()=>expect(parseRepo("octocat/Hello-World")).toBe("octocat/Hello-World"));
 test("rejects path traversal segments",()=>{expect(()=>parseRepo("../users")).toThrow();expect(()=>parseRepo("owner/..")).toThrow();});
 test("rejects extra path segments and URL syntax",()=>{expect(()=>parseRepo("owner/repo/issues")).toThrow();expect(()=>parseRepo("https://github.com/owner/repo")).toThrow();});
});
