import { wordleFeedback } from "./engine";
type Session=
 |{kind:"trivia";question:string;answer:string;expiresAt:number}
 |{kind:"hangman";word:string;guessed:string[];wrong:number;expiresAt:number}
 |{kind:"wordle";word:string;guesses:string[];expiresAt:number}
 |{kind:"minesweeper";mines:number[];revealed:number[];expiresAt:number}
 |{kind:"blackjack";player:number[];dealer:number[];done:boolean;expiresAt:number};
const sessions=new Map<string,Session>();
const trivia=[{question:"Which data structure uses FIFO order?",answer:"queue"},{question:"What does SQL stand for?",answer:"structured query language"},{question:"Which protocol secures HTTP?",answer:"tls"},{question:"What is the time complexity of binary search?",answer:"log n"},{question:"Which language runs natively in web browsers?",answer:"javascript"}];
const hangmanWords=["typescript","discord","database","compiler","function","algorithm"];
const wordleWords=["apple","grape","bunny","cider","plant","robot","bytes","loops"];
function key(guildId:string,userId:string):string{return guildId+":"+userId;}
function pick<T>(items:readonly T[],random:()=>number):T{const value=random();return items[Math.min(items.length-1,Math.max(0,Math.floor((Number.isFinite(value)?value:0)*items.length)))]!;}
function shuffledCells(random:()=>number):number[]{
 const cells=Array.from({length:25},(_,index)=>index);
 for(let index=cells.length-1;index>0;index--){
  const value=random(),sample=Number.isFinite(value)?value:0;
  const other=Math.min(index,Math.max(0,Math.floor(sample*(index+1))));
  [cells[index],cells[other]]=[cells[other]!,cells[index]!];
 }
 return cells.slice(0,4);
}
function prune(now:number):void{for(const[id,session]of sessions)if(session.expiresAt<=now)sessions.delete(id);while(sessions.size>1_000)sessions.delete(sessions.keys().next().value as string);}
function displayHangman(session:Extract<Session,{kind:"hangman"}>):string{return [...session.word].map(char=>session.guessed.includes(char)?char:"_").join(" ");}
function drawCard(random:()=>number):number{const value=random();return Math.floor((Number.isFinite(value)?Math.min(0.999999999,Math.max(0,value)):0)*10)+1;}
export function startSession(guildId:string,userId:string,kind:Session["kind"],random:()=>number=Math.random,now=Date.now()):string{
 prune(now);const id=key(guildId,userId),expiresAt=now+10*60_000;
 if(kind==="trivia"){const q=pick(trivia,random);sessions.set(id,{kind,question:q.question,answer:q.answer,expiresAt});return "Trivia: "+q.question+"\nReply with !game answer <answer>.";}
 if(kind==="hangman"){const word=pick(hangmanWords,random);const session:Extract<Session,{kind:"hangman"}>={kind,word,guessed:[],wrong:0,expiresAt};sessions.set(id,session);return "Hangman started: "+displayHangman(session)+"\nGuess with !game letter <letter>.";}
 if(kind==="wordle"){const word=pick(wordleWords,random);sessions.set(id,{kind,word,guesses:[],expiresAt});return "Wordle started. Guess a five-letter word with !game guess <word>. You have six attempts.";}
 if(kind==="minesweeper"){const mines=shuffledCells(random);sessions.set(id,{kind,mines,revealed:[],expiresAt});return "Minesweeper started: 5×5 board, four mines. Reveal with !game reveal <row> <column> (1–5).";}
 const player=[drawCard(random),drawCard(random)],dealer=[drawCard(random),drawCard(random)];sessions.set(id,{kind,player,dealer,done:false,expiresAt});return "Blackjack started. Your total: "+player.reduce((a,b)=>a+b,0)+". Dealer shows "+dealer[0]+". Use !game hit or !game stand. No betting or real money.";
}
export function moveSession(guildId:string,userId:string,action:string,random:()=>number=Math.random,now=Date.now()):string{
 prune(now);const id=key(guildId,userId),session=sessions.get(id);if(!session)return "No active game. Start one with !game <game>.";
 if(session.kind==="trivia"&&action.startsWith("answer ")){const answer=action.slice(7).trim().toLowerCase();sessions.delete(id);return answer===session.answer?"Correct!":"Not quite. The answer was: "+session.answer+".";}
 if(session.kind==="hangman"&&action.startsWith("letter ")){
  const letter=action.slice(7).trim().toLowerCase();if(!/^[a-z]$/u.test(letter))return "Guess one letter from A to Z.";
  if(session.guessed.includes(letter))return "You already guessed that letter.";
  session.guessed.push(letter);if(!session.word.includes(letter))session.wrong++;
  if([...session.word].every(char=>session.guessed.includes(char))){sessions.delete(id);return "You won! The word was "+session.word+".";}
  if(session.wrong>=6){sessions.delete(id);return "Game over. The word was "+session.word+".";}
  return displayHangman(session)+"\nWrong guesses: "+session.wrong+"/6";
 }
 if(session.kind==="wordle"&&action.startsWith("guess ")){
  const guess=action.slice(6).trim().toLowerCase();if(!/^[a-z]{5}$/u.test(guess))return "Enter exactly five letters.";
  session.guesses.push(guess);const feedback=wordleFeedback(session.word,guess).join("");
  if(guess===session.word){sessions.delete(id);return feedback+"\nSolved in "+session.guesses.length+" guesses!";}
  if(session.guesses.length>=6){sessions.delete(id);return feedback+"\nOut of guesses. The word was "+session.word+".";}
  return feedback+"\nAttempt "+session.guesses.length+"/6.";
 }
 if(session.kind==="minesweeper"&&action.startsWith("reveal ")){
  const parts=action.slice(7).split(/[ ,]+/u).map(Number);if(parts.length!==2||parts.some(n=>!Number.isInteger(n)||n<1||n>5))return "Use row and column numbers from 1 to 5.";
  const cell=(parts[0]!-1)*5+parts[1]!-1;if(session.revealed.includes(cell))return "That cell is already revealed.";
  if(session.mines.includes(cell)){sessions.delete(id);return "Boom! You hit a mine. Start another board with !game minesweeper.";}
  session.revealed.push(cell);let count=0;for(let r=-1;r<=1;r++)for(let c=-1;c<=1;c++){if(!r&&!c)continue;const row=parts[0]!-1+r,col=parts[1]!-1+c;if(row>=0&&row<5&&col>=0&&col<5&&session.mines.includes(row*5+col))count++;}
  if(session.revealed.length===21){sessions.delete(id);return "Board cleared. You won Minesweeper!";}
  return "Safe cell. Adjacent mines: "+count+". Safe cells revealed: "+session.revealed.length+"/21.";
 }
 if(session.kind==="blackjack"&&!session.done){
  if(action==="hit"){session.player.push(drawCard(random));const total=session.player.reduce((a,b)=>a+b,0);if(total>21){sessions.delete(id);return "Bust at "+total+". Dealer wins.";}return "You drew a card. Your total: "+total+". Use !game hit or !game stand.";}
  if(action==="stand"){while(session.dealer.reduce((a,b)=>a+b,0)<17)session.dealer.push(drawCard(random));const player=session.player.reduce((a,b)=>a+b,0),dealer=session.dealer.reduce((a,b)=>a+b,0);sessions.delete(id);return "Your total: "+player+" | Dealer: "+dealer+"\n"+(dealer>21||player>dealer?"You win!":player===dealer?"Push.":"Dealer wins.");}
 }
 return "That move does not match your active game.";
}
export function clearSessions():void{sessions.clear();}
