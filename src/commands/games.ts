import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { playRps,ticTacToeWinner,connectFourWinner,dropConnectFour,type ConnectCell } from "../modules/games/engine";
import { startSession, moveSession } from "../modules/games/sessions";
import { startBoardGame, moveBoardGame } from "../modules/games/board-sessions";
const slash=new SlashCommandBuilder().setName("game").setDescription("Play a game.")
 .addSubcommand(s=>s.setName("rps").setDescription("Rock paper scissors.").addStringOption(o=>o.setName("choice").setDescription("Your choice").setRequired(true).addChoices({name:"Rock",value:"rock"},{name:"Paper",value:"paper"},{name:"Scissors",value:"scissors"})))
 .addSubcommand(s=>s.setName("tictactoe").setDescription("Play Tic-Tac-Toe against the bot."))
 .addSubcommand(s=>s.setName("connect4").setDescription("Play Connect Four against the bot."))
 .addSubcommand(s=>s.setName("trivia").setDescription("Start programming trivia."))
 .addSubcommand(s=>s.setName("hangman").setDescription("Start hangman."))
 .addSubcommand(s=>s.setName("wordle").setDescription("Start a Wordle-style puzzle."))
 .addSubcommand(s=>s.setName("minesweeper").setDescription("Start Minesweeper."))
 .addSubcommand(s=>s.setName("blackjack").setDescription("Start non-monetary blackjack."))
 .addSubcommand(s=>s.setName("move").setDescription("Make a move in your active game.").addStringOption(o=>o.setName("action").setDescription("answer, letter, guess, reveal, hit, or stand").setRequired(true)));
export const gamesCommand:BotCommand={name:"game",description:"RPS, Tic-Tac-Toe, Connect Four, Trivia, Hangman, Wordle, Minesweeper, Blackjack.",aliases:["games"],access:"public",cooldownMs:2000,slash,
 async execute(ctx){
  if(!ctx.guildId){await ctx.reply("Use games in a server.");return;}
  const[sub,...args]=ctx.args,arg=args.join(" ");
  if(sub==="tictactoe"||sub==="connect4"){await ctx.reply(startBoardGame(ctx.guildId,ctx.userId,sub));return;}
  if(["trivia","hangman","wordle","minesweeper","blackjack"].includes(sub??"")){await ctx.reply(startSession(ctx.guildId,ctx.userId,sub as "trivia"|"hangman"|"wordle"|"minesweeper"|"blackjack"));return;}
  if(sub==="move"){await ctx.reply(moveBoardGame(ctx.guildId,ctx.userId,arg)??moveSession(ctx.guildId,ctx.userId,arg));return;}
  if(sub==="rps"){if(!["rock","paper","scissors"].includes(arg)){await ctx.reply("Choose rock, paper, or scissors.");return;}const bot=(["rock","paper","scissors"] as const)[Math.floor(Math.random()*3)]!;await ctx.reply("You: "+arg+" | Bot: "+bot+"\nResult: "+playRps(arg as "rock"|"paper"|"scissors",bot));return;}
  if(sub==="tictactoe"){const board:(string|null)[]=Array(9).fill(null);for(const token of arg.split(",")){const n=Number(token.trim())-1;if(!Number.isInteger(n)||n<0||n>8||board[n])continue;board[n]="X";if(ticTacToeWinner(board)==="X")break;const empty=board.map((v,i)=>v===null?i:-1).filter(i=>i>=0);if(!empty.length)break;board[empty[Math.floor(Math.random()*empty.length)]!] ="O";if(ticTacToeWinner(board)==="O")break;}await ctx.reply(board.map((v,i)=>v??String(i+1)).reduce((a,v,i)=>a+(i%3===0?"\n":" | ")+v,""));return;}
  if(sub==="connect4"){const board:ConnectCell[][]=Array.from({length:6},()=>Array(7).fill(null));for(const token of arg.split(",")){const col=Number(token.trim())-1;if(!dropConnectFour(board,col,"R"))continue;if(connectFourWinner(board)==="R")break;const options=Array.from({length:7},(_,i)=>i).filter(i=>board[0]![i]===null);if(!options.length)break;dropConnectFour(board,options[Math.floor(Math.random()*options.length)]!,"Y");if(connectFourWinner(board)==="Y")break;}const rendered=board.map(row=>row.map(v=>v==="R"?"🔴":v==="Y"?"🟡":"⚪").join("")).join("\n"),winner=connectFourWinner(board);await ctx.reply(rendered+"\n1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣\n"+(winner?"Winner: "+winner:"Game ended. R=you, Y=bot."));return;}
  await ctx.reply("Games: rps, tictactoe, connect4, trivia, hangman, wordle, minesweeper, blackjack. Use game move <action> for active games.");
 }
};
