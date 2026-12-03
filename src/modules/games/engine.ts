export type GameResult="win"|"loss"|"draw";
export function playRps(player:"rock"|"paper"|"scissors",bot:"rock"|"paper"|"scissors"):GameResult{if(player===bot)return "draw";return({rock:"scissors",paper:"rock",scissors:"paper"} as const)[player]===bot?"win":"loss";}
export function gameMoveAction(subcommand:string,args:readonly string[]):string|null{
 if(subcommand==="move")return args.join(" ").trim();
 if(["answer","letter","guess","reveal","hit","stand"].includes(subcommand))return [subcommand,...args].join(" ").trim();
 return null;
}
export function ticTacToeWinner(board:readonly(string|null)[]):string|null{
 if(board.length!==9)throw new Error("Board must contain nine cells.");
 const lines:readonly(readonly[number,number,number])[]=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
 for(const[a,b,c]of lines){const value=board[a];if(value&&value===board[b]&&value===board[c])return value;}return null;
}
export function isTicTacToeDraw(board:readonly(string|null)[]):boolean{
 if(board.length!==9)throw new Error("Board must contain nine cells.");
 return board.every(cell=>cell!==null)&&ticTacToeWinner(board)===null;
}
export type WordleMark="🟩"|"🟨"|"⬛";
export function wordleFeedback(target:string,guess:string):WordleMark[]{
 const answer=[...target],attempt=[...guess];
 if(answer.length!==attempt.length)throw new Error("Wordle guess length must match the answer.");
 const marks:WordleMark[]=Array.from({length:answer.length},()=>"⬛");
 const remaining=new Map<string,number>();
 for(let index=0;index<answer.length;index++){
  if(attempt[index]===answer[index])marks[index]="🟩";
  else remaining.set(answer[index]!, (remaining.get(answer[index]!)??0)+1);
 }
 for(let index=0;index<attempt.length;index++){
  if(marks[index]==="🟩")continue;
  const count=remaining.get(attempt[index]!)??0;
  if(count>0){marks[index]="🟨";remaining.set(attempt[index]!,count-1);}
 }
 return marks;
}
export type ConnectCell="R"|"Y"|null;
export function connectFourWinner(board:readonly ConnectCell[][]):ConnectCell{
 if(board.length!==6||board.some(row=>row.length!==7))throw new Error("Connect Four board must be 6 by 7.");
 for(let r=0;r<6;r++)for(let c=0;c<7;c++){const value=board[r]![c];if(!value)continue;
  const directions:[[number,number],[number,number],[number,number],[number,number]]=[[0,1],[1,0],[1,1],[1,-1]];
  for(const[dr,dc]of directions){let count=1;for(let step=1;step<4;step++){const nr=r+dr*step,nc=c+dc*step;if(nr<0||nr>=6||nc<0||nc>=7||board[nr]![nc]!==value)break;count++;}if(count>=4)return value;}
 }return null;
}
export function isConnectFourDraw(board:readonly ConnectCell[][]):boolean{
 if(board.length!==6||board.some(row=>row.length!==7))throw new Error("Connect Four board must be 6 by 7.");
 return board.every(row=>row.every(cell=>cell!==null))&&connectFourWinner(board)===null;
}
export function dropConnectFour(board:ConnectCell[][],column:number,player:"R"|"Y"):boolean{
 if(board.length!==6||board.some(row=>row.length!==7)||!Number.isInteger(column)||column<0||column>6)return false;
 for(let row=5;row>=0;row--)if(board[row]![column]===null){board[row]![column]=player;return true;}return false;
}
