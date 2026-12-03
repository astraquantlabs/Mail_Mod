export type GameResult="win"|"loss"|"draw";
export function playRps(player:"rock"|"paper"|"scissors",bot:"rock"|"paper"|"scissors"):GameResult{
 if(player===bot)return "draw";
 return ({rock:"scissors",paper:"rock",scissors:"paper"} as const)[player]===bot?"win":"loss";
}
export function ticTacToeWinner(board:readonly(string|null)[]):string|null{
 if(board.length!==9)throw new Error("Board must contain nine cells.");
 const lines:readonly(readonly[number,number,number])[]=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
 for(const [a,b,c] of lines){const value=board[a];if(value&&value===board[b]&&value===board[c])return value;}
 return null;
}
