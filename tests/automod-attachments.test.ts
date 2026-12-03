import {describe,expect,test} from "bun:test";
import {detectAttachmentRisk} from "../src/modules/automod/attachments";
describe("automod attachment risk",()=>{
 test("blocks executable and installer extensions",()=>{expect(detectAttachmentRisk("payload.EXE")?.score).toBe(95);expect(detectAttachmentRisk("setup.msi")?.rule).toBe("dangerous_attachment");});
 test("flags common programming scripts for review without automatic deletion",()=>{expect(detectAttachmentRisk("example.js")?.score).toBeLessThan(50);expect(detectAttachmentRisk("deploy.sh")?.rule).toBe("suspicious_script_attachment");});
 test("does not flag source files without a risky extension",()=>{expect(detectAttachmentRisk("main.go")).toBeNull();expect(detectAttachmentRisk(".bashrc")).toBeNull();});
 test("checks the final extension of double-extension filenames",()=>{expect(detectAttachmentRisk("invoice.pdf.exe")?.score).toBe(95);});
});
