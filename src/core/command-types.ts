import type {
  Client, GuildMember, EmbedBuilder, Message, MessageCreateOptions, SlashCommandBuilder,
} from "discord.js";

export type AccessLevel = "public" | "staff" | "admin";
export type HelpCategory =
  | "Basic" | "Moderation" | "CustCommands" | "Infractions" | "Reminders"
  | "Emoji" | "AntiRaid" | "Fun" | "ServerAdmin";

export interface CommandContext {
  client: Client;
  guildId: string | null;
  userId: string;
  member: GuildMember | null;
  args: string[];
  rawArgs?: string;
  options?: Record<string, string>;
  channelId: string;
  reply(content: string): Promise<Message>;
  replyEmbed(
    embed: EmbedBuilder | EmbedBuilder[],
    components?: NonNullable<MessageCreateOptions["components"]>,
  ): Promise<Message>;
  replyFile(filename: string, content: string): Promise<Message>;
}

type SlashCommandLike = { toJSON: SlashCommandBuilder["toJSON"] };
export interface BotCommand {
  name: string;
  description: string;
  aliases?: string[];
  category?: HelpCategory;
  usage?: string;
  access: AccessLevel;
  cooldownMs?: number;
  slash: SlashCommandLike;
  execute(context: CommandContext): Promise<void>;
}
