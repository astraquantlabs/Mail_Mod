import { SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { gameMoveAction,playRps } from "../modules/games/engine";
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
 .addSubcommand(s=>s.setName("move").setDescription("Make a move in your active game.").addStringOption(o=>o.setName("action").setDescription("answer, letter, guess, reveal, hit, stand, or board position").setRequired(true)));
export const gamesCommand:BotCommand={name:"game",description:"RPS, Tic-Tac-Toe, Connect Four, Trivia, Hangman, Wordle, Minesweeper, Blackjack.",aliases:["games"],access:"public",cooldownMs:2000,slash,
 async execute(ctx){
  if(!ctx.guildId){await ctx.reply("Use games in a server.");return;}
  const[sub,...args]=ctx.args,arg=args.join(" ");
  if(sub==="tictactoe"||sub==="connect4"){await ctx.reply(startBoardGame(ctx.guildId,ctx.userId,sub));return;}
  if(["trivia","hangman","wordle","minesweeper","blackjack"].includes(sub??"")){await ctx.reply(startSession(ctx.guildId,ctx.userId,sub as "trivia"|"hangman"|"wordle"|"minesweeper"|"blackjack"));return;}
  const move=gameMoveAction(sub??"",args);
  if(move!==null){await ctx.reply(moveBoardGame(ctx.guildId,ctx.userId,move)??moveSession(ctx.guildId,ctx.userId,move));return;}
  if(sub==="rps"){if(!["rock","paper","scissors"].includes(arg)){await ctx.reply("Choose rock, paper, or scissors.");return;}const bot=(["rock","paper","scissors"] as const)[Math.floor(Math.random()*3)]!;await ctx.reply("You: "+arg+" | Bot: "+bot+"\nResult: "+playRps(arg as "rock"|"paper"|"scissors",bot));return;}
  await ctx.reply("Games: rps, tictactoe, connect4, trivia, hangman, wordle, minesweeper, blackjack. Use game move <action> for active games.");
 }
};
