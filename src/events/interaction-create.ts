import { Events, type Client } from "discord.js";
import type { CommandDispatcher } from "../core/command-dispatcher";
export function registerInteractionCreate(client: Client, dispatcher: CommandDispatcher): void {
  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    await interaction.deferReply();
    const member = interaction.guild ? await interaction.guild.members.fetch(interaction.user.id).catch(() => null) : null;
    const context = {
      client, guildId: interaction.guildId, userId: interaction.user.id, member,
      args: interaction.options.data.map((option) => String(option.value ?? "")),
      reply: async (content: string) => interaction.editReply(content),
      replyEmbed: async (embed: import("discord.js").EmbedBuilder, components: import("discord.js").ActionRowBuilder<import("discord.js").AnyComponentBuilder>[]) => interaction.editReply({ embeds: [embed], components }),
    };
    try { await dispatcher.dispatch(interaction.commandName, context); }
    catch (error) { console.error("Slash command failed", error); await interaction.editReply("The command failed. The error was logged."); }
  });
}
