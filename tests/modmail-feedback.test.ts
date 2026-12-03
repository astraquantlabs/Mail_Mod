import {describe,expect,test} from "bun:test";
import {isValidFeedbackRating} from "../src/modules/modmail/feedback-policy";
describe("modmail feedback rating validation",()=>{
 test("accepts integer ratings from one through five",()=>{for(let rating=1;rating<=5;rating++)expect(isValidFeedbackRating(rating)).toBe(true);});
 test("rejects out-of-range and fractional ratings",()=>{expect(isValidFeedbackRating(0)).toBe(false);expect(isValidFeedbackRating(6)).toBe(false);expect(isValidFeedbackRating(2.5)).toBe(false);});
});
