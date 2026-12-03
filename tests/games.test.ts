import {describe,expect,test} from "bun:test";
import {playRps,ticTacToeWinner} from "../src/modules/games/engine";
describe("game engines",()=>{
 test("RPS draw and win outcomes",()=>{expect(playRps("rock","rock")).toBe("draw");expect(playRps("rock","scissors")).toBe("win");});
 test("tic-tac-toe detects horizontal winner",()=>expect(ticTacToeWinner(["X","X","X",null,"O",null,null,null,"O"])).toBe("X"));
 test("tic-tac-toe returns null for no winner",()=>expect(ticTacToeWinner(["X","O","X","X","O","O","O","X","X"])).toBe(null));
});
