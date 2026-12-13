import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, Events, type Client,
} from "discord.js";
import type { CommandContext } from "../core/command-types";
import type { CommandDispatcher } from "../core/command-dispatcher";
import { logger } from "../core/logger";
import { applyPvpAction, type PvpView } from "../modules/games/pvp";
import { recordGameResult } from "../modules/games/leaderboard";
import { errorEmbed, responseEmbed } from "../embeds";

function renderPvp(view: PvpView): { embeds: EmbedBuilder[]; components: ActionRowBuilder<ButtonBuilder>[] } {
  const description = view.status === "pending"
    ? "Waiting for <@" + view.opponentId + "> to accept the challenge."
    : view.status === "declined" ? "Challenge declined."
      : view.status === "finished"
        ? (view.winner ? "Winner: <@" + view.winner + ">." : "Game ended in a draw.")
        : "Turn: <@" + view.turn + ">\nX: <@" + view.challengerId + "> | O: <@" + view.opponentId + ">";
  const embed = responseEmbed(description).setTitle("Tic-Tac-Toe");
  const components: ActionRowBuilder<ButtonBuilder>[] = [];
  if (view.status === "pending") {
    components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId("pvp:accept:" + view.id).setLabel("Accept").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId("pvp:decline:" + view.id).setLabel("Decline").setStyle(ButtonStyle.Secondary),
    ));
  } else if (view.status === "active") {
    for (let row = 0; row < 3; row++) {
      const buttons = Array.from({ length: 3 }, (_, column) => {
        const index = row * 3 + column, cell = view.board[index];
        return new ButtonBuilder().setCustomId("pvp:move:" + view.id + ":" + (index + 1))
          .setLabel(cell ?? String(index + 1)).setStyle(cell === "X" ? ButtonStyle.Primary : cell === "O" ? ButtonStyle.Success : ButtonStyle.Secondary)
          .setDisabled(cell !== null);
      });
      components.push(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons));
    }
  }
  return { embeds: [embed], components };
}

async function handlePvpButton(interaction: import("discord.js").ButtonInteraction): Promise<void> {
  const parts = interaction.customId.split(":");
  if (parts[0] !== "pvp" || !parts[2]) return;
  const action = parts[1];
  const result = action === "accept" || action === "decline"
    ? applyPvpAction(parts[2], interaction.guildId ?? "", interaction.user.id, { type: action })
    : action === "move" ? applyPvpAction(parts[2], interaction.guildId ?? "", interaction.user.id, { type: "move", position: Number(parts[3]) })
      : null;
  if (!result) { await interaction.reply({ embeds: [errorEmbed("Unknown game action")], ephemeral: true }); return; }
  if (!result.ok) { await interaction.reply({ embeds: [errorEmbed("Game action rejected", result.message)], ephemeral: true }); return; }
  if (!result.view) { await interaction.update({ embeds: [responseEmbed(result.message)], components: [] }); return; }
  if (result.view.status === "finished" && interaction.guildId) {
    if (result.view.winner) {
      recordGameResult(interaction.guildId, result.view.winner, "all", "win");
      const loser = result.view.winner === result.view.challengerId ? result.view.opponentId : result.view.challengerId;
      recordGameResult(interaction.guildId, loser, "all", "loss");
    } else {
      recordGameResult(interaction.guildId, result.view.challengerId, "all", "draw");
      recordGameResult(interaction.guildId, result.view.opponentId, "all", "draw");
    }
  }
  await interaction.update({ ...renderPvp(result.view) });
}

export function registerInteractionCreate(client: Client, dispatcher: CommandDispatcher): void {
  client.on(Events.InteractionCreate, interaction => {
    if (interaction.isButton() && interaction.customId.startsWith("pvp:")) {
      void handlePvpButton(interaction).catch(error => {
        logger.error({ err: error, customId: interaction.customId }, "PvP button handler failed");
        if (!interaction.replied && !interaction.deferred) void interaction.reply({ embeds: [errorEmbed("Game action failed", "Please try again.")], ephemeral: true }).catch(() => undefined);
      });
      return;
    }
    if (!interaction.isChatInputCommand()) return;
    void (async () => {
      try {
        await interaction.deferReply({ ephemeral: interaction.commandName === "announce" });
        const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
        const args = interaction.options.data.flatMap(option =>
          option.options ? [option.name, ...option.options.map(child => String(child.value ?? ""))] : [String(option.value ?? "")]);
        const options = Object.fromEntries(interaction.options.data.map(option => [option.name, String(option.value ?? "")]));
        const context: CommandContext = {
          client, guildId: interaction.guildId, userId: interaction.user.id, member, args, options,
          channelId: interaction.channelId ?? "",
          reply: async content => interaction.editReply({ embeds: [responseEmbed(content)] }),
          replyEmbed: async (embed, components = []) => interaction.editReply({ embeds: Array.isArray(embed) ? embed : [embed], components }),
          replyFile: async (filename, content) => interaction.editReply({
            embeds: [responseEmbed("File attached: " + filename)],
            files: [{ attachment: Buffer.from(content, "utf8"), name: filename }],
          }),
        };
        await dispatcher.dispatch(interaction.commandName, context);
      } catch (error) {
        logger.error({ err: error, command: interaction.commandName }, "Slash command handler failed");
        if (interaction.deferred || interaction.replied) await interaction.editReply({ embeds: [errorEmbed("Command failed", "The error was logged. Please try again later.")] }).catch(() => undefined);
        else await interaction.reply({ embeds: [errorEmbed("Command failed", "The error was logged. Please try again later.")], ephemeral: true }).catch(() => undefined);
      }
    })();
  });
}
