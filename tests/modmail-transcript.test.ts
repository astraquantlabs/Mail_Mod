import {describe,expect,test} from "bun:test";
import {buildHtmlTranscript} from "../src/modules/modmail/transcript";
describe("HTML transcript output",()=>{
 test("escapes user-controlled markup",()=>{const html=buildHtmlTranscript(4,[{author_id:"u",direction:"inbound",created_at:"now",content:"<script>alert(1)</script> & quote"}]);expect(html).not.toContain("<script>");expect(html).toContain("&lt;script&gt;");expect(html).toContain("&amp;");});
 test("renders an empty transcript safely",()=>expect(buildHtmlTranscript(5,[])).toContain("No messages stored."));
});
