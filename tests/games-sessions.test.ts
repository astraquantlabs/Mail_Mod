import {describe,expect,test} from "bun:test";
import {startSession,moveSession,clearSessions} from "../src/modules/games/sessions";
describe("stateful games",()=>{
 test("trivia session accepts a correct answer",()=>{clearSessions();startSession("g","u","trivia",()=>0);expect(moveSession("g","u","answer queue")).toBe("Correct!");});
 test("hangman accepts letters and ends on win",()=>{clearSessions();startSession("g","u","hangman",()=>0);for(const letter of "typescript")moveSession("g","u","letter "+letter,()=>0);expect(moveSession("g","u","letter z")).toContain("No active game");});
 test("Wordle requires five letters",()=>{clearSessions();startSession("g","u","wordle",()=>0);expect(moveSession("g","u","guess no")).toBe("Enter exactly five letters.");});
 test("Minesweeper validates coordinates",()=>{clearSessions();let index=0;startSession("g","u","minesweeper",()=>index++/25);expect(moveSession("g","u","reveal 6 1")).toBe("Use row and column numbers from 1 to 5.");});
 test("Blackjack rejects unsupported action",()=>{clearSessions();startSession("g","u","blackjack",()=>0);expect(moveSession("g","u","double",()=>0)).toBe("That move does not match your active game.");});
});
