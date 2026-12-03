import {describe,expect,test} from "bun:test";
import {gameMoveAction,playRps,ticTacToeWinner,connectFourWinner,dropConnectFour,type ConnectCell} from "../src/modules/games/engine";
describe("game engines",()=>{
 test("RPS draw and win outcomes",()=>{expect(playRps("rock","rock")).toBe("draw");expect(playRps("rock","scissors")).toBe("win");});
 test("tic-tac-toe detects horizontal winner",()=>expect(ticTacToeWinner(["X","X","X",null,"O",null,null,null,"O"])).toBe("X"));
 test("tic-tac-toe returns null for no winner",()=>expect(ticTacToeWinner(["X","O","X","X","O","O","O","X","X"])).toBe(null));
 test("Connect Four detects a vertical winner",()=>{const board:ConnectCell[][]=Array.from({length:6},()=>Array(7).fill(null));dropConnectFour(board,0,"R");dropConnectFour(board,0,"R");dropConnectFour(board,0,"R");dropConnectFour(board,0,"R");expect(connectFourWinner(board)).toBe("R");});
 test("Connect Four rejects a full column",()=>{const board:ConnectCell[][]=Array.from({length:6},()=>Array(7).fill(null));for(let i=0;i<6;i++)expect(dropConnectFour(board,2,"R")).toBe(true);expect(dropConnectFour(board,2,"Y")).toBe(false);});
 test("active game instructions map direct command aliases to session moves",()=>{expect(gameMoveAction("answer",["queue"])).toBe("answer queue");expect(gameMoveAction("letter",["a"])).toBe("letter a");expect(gameMoveAction("guess",["apple"])).toBe("guess apple");expect(gameMoveAction("reveal",["2","3"])).toBe("reveal 2 3");expect(gameMoveAction("hit",[])).toBe("hit");expect(gameMoveAction("stand",[])).toBe("stand");});
 test("slash move subcommand uses the shared action path",()=>expect(gameMoveAction("move",["answer","queue"])).toBe("answer queue"));
 test("unrecognized game actions do not reach session engines",()=>expect(gameMoveAction("setup",["x"])).toBe(null));
});
