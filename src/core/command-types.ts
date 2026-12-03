import type { Client, GuildMember } from "discord.js";
import type { SlashCommandBuilder } from "discord.js";
export type AccessLevel = "public" | "staff" | "admin";
export interface CommandContext {
  client: Client; guildId: string | null; userId: string; member: GuildMember | null;
  args: string[]; reply(content: string): Promise<unknown>;
}
export interface BotCommand {
  name: string; description: string; aliases?: string[]; access: AccessLevel;
  cooldownMs?: number; slash: SlashCommandBuilder; execute(context: CommandContext): Promise<void>;
}
