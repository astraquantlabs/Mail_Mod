import type { Client, GuildMember, EmbedBuilder, MessageCreateOptions, SlashCommandBuilder } from "discord.js";
export type AccessLevel = "public" | "staff" | "admin";
export interface CommandContext {
  client: Client;
  guildId: string | null;
  userId: string;
  member: GuildMember | null;
  args: string[];
  reply(content: string): Promise<unknown>;
  replyEmbed(embed: EmbedBuilder, components: NonNullable<MessageCreateOptions["components"]>): Promise<unknown>;
}
export interface BotCommand {
  name: string;
  description: string;
  aliases?: string[];
  access: AccessLevel;
  cooldownMs?: number;
  slash: SlashCommandBuilder;
  execute(context: CommandContext): Promise<void>;
}
