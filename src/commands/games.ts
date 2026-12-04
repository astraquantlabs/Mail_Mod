import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder } from "discord.js";
import type { BotCommand } from "../core/command-types";
import { gameMoveAction, playRps } from "../modules/games/engine";
import { startSession, moveSession } from "../modules/games/sessions";
import { startBoardGame, moveBoardGame } from "../modules/games/board-sessions";
import { gameLeaderboard, recordGameResult } from "../modules/games/leaderboard";
import { createPvpChallenge } from "../modules/games/pvp";

const slash = new SlashCommandBuilder().setName("game").setDescription("Play a game.")
 .addSubcommand(s => s.setName("rps").setDescription("Rock paper scissors.").addStringOption(o => o.setName("choice").setDescription("Your choice").setRequired(true).addChoices({name:"Rock",value:"rock"},{name:"Paper",value:"paper"},{name:"Scissors",value:"scissors"})))
 .addSubcommand(s => s.setName("tictactoe").setDescription("Play Tic-Tac-Toe against the bot."))
 .addSubcommand(s => s.setName("connect4").setDescription("Play Connect Four against the bot."))
 .addSubcommand(s => s.setName("trivia").setDescription("Start programming trivia."))
 .addSubcommand(s => s.setName("hangman").setDescription("Start hangman."))
 .addSubcommand(s => s.setName("wordle").setDescription("Start a Wordle-style puzzle."))
 .addSubcommand(s => s.setName("minesweeper").setDescription("Start Minesweeper."))
 .addSubcommand(s => s.setName("blackjack").setDescription("Start non-monetary blackjack."))
 .addSubcommand(s => s.setName("move").setDescription("Make a move in your active game.").addStringOption(o => o.setName("action").setDescription("answer, letter, guess, reveal, hit, stand, or board position").setRequired(true)))
 .addSubcommand(s => s.setName("leaderboard").setDescription("Show persistent server game results."))
 .addSubcommand(s => s.setName("challenge").setDescription("Challenge a member to Tic-Tac-Toe.").addUserOption(o => o.setName("user").setDescription("Opponent").setRequired(true)));

function resultFromMessage(message: string): "win" | "loss" | "draw" | null {
 const text = message.toLowerCase();
 if (text.includes("draw!") || text.includes("push.")) return "draw";
 if (text.includes("you win") || text.includes("you won") || text.includes("correct!") || text.includes("solved in") || text.includes("board cleared")) return "win";
 if (text.includes("bot wins") || text.includes("the bot wins") || text.includes("not quite") || text.includes("game over") || text.includes("out of guesses") || text.includes("boom!") || text.includes("bust at") || text.includes("dealer wins")) return "loss";
 return null;
}
async function replyAndRecord(ctx: Parameters<BotCommand["execute"]>[0], game: string, message: string): Promise<void> {
 const result = resultFromMessage(message);
 if (result && ctx.guildId) recordGameResult(ctx.guildId, ctx.userId, game, result);
 await ctx.reply(message);
}

export const gamesCommand: BotCommand = {
 name: "game", description: "RPS, Tic-Tac-Toe, Connect Four, Trivia, Hangman, Wordle, Minesweeper, Blackjack, PvP challenges, and leaderboard.",
 aliases: ["games"], access: "public", cooldownMs: 2000, slash,
 async execute(ctx) {
  if (!ctx.guildId) { await ctx.reply("Use games in a server."); return; }
  const [sub, ...args] = ctx.args, arg = args.join(" ");
  if (sub === "challenge") {
   const targetId = args[0]?.match(/\d{17,20}/u)?.[0];
   if (!targetId || targetId === ctx.userId) { await ctx.reply("Mention another server member to challenge."); return; }
   const guild = await ctx.client.guilds.fetch(ctx.guildId);
   const opponent = await guild.members.fetch(targetId).catch(() => null);
   if (!opponent || opponent.user.bot) { await ctx.reply("Choose a real server member, not a bot."); return; }
   const challenge = createPvpChallenge(ctx.guildId, ctx.userId, targetId);
   const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId("pvp:accept:" + challenge.id).setLabel("Accept").setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId("pvp:decline:" + challenge.id).setLabel("Decline").setStyle(ButtonStyle.Secondary),
   );
   const embed = new EmbedBuilder().setTitle("Tic-Tac-Toe challenge").setDescription("<@" + ctx.userId + "> challenged <@" + targetId + ">. Only the challenged member can respond.");
   await ctx.replyEmbed(embed, [row]);
   return;
  }
  if (sub === "leaderboard") {
   const rows = gameLeaderboard(ctx.guildId);
   await ctx.reply(rows.length ? rows.map((row, index) => (index + 1) + ". <@" + row.user_id + "> — " + row.wins + " wins, " + row.losses + " losses, " + row.draws + " draws").join("\n") : "No completed games recorded yet.");
   return;
  }
  if (sub === "tictactoe" || sub === "connect4") { await ctx.reply(startBoardGame(ctx.guildId, ctx.userId, sub)); return; }
  if (["trivia", "hangman", "wordle", "minesweeper", "blackjack"].includes(sub ?? "")) {
   await ctx.reply(startSession(ctx.guildId, ctx.userId, sub as "trivia" | "hangman" | "wordle" | "minesweeper" | "blackjack")); return;
  }
  const move = gameMoveAction(sub ?? "", args);
  if (move !== null) {
   const response = moveBoardGame(ctx.guildId, ctx.userId, move) ?? moveSession(ctx.guildId, ctx.userId, move);
   await replyAndRecord(ctx, "all", response);
   return;
  }
  if (sub === "rps") {
   if (!["rock", "paper", "scissors"].includes(arg)) { await ctx.reply("Choose rock, paper, or scissors."); return; }
   const bot = (["rock", "paper", "scissors"] as const)[Math.floor(Math.random() * 3)]!;
   const result = playRps(arg as "rock" | "paper" | "scissors", bot);
   recordGameResult(ctx.guildId, ctx.userId, "all", result);
   await ctx.reply("You: " + arg + " | Bot: " + bot + "\nResult: " + result);
   return;
  }
  await ctx.reply("Games: rps, tictactoe, connect4, trivia, hangman, wordle, minesweeper, blackjack, challenge @member, leaderboard. Use game move <action> for active games.");
 }
};
