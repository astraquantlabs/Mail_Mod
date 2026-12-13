import { z } from "zod";
const schema = z.object({
  DISCORD_TOKEN: z.string().min(1),
  DISCORD_APPLICATION_ID: z.string().regex(/^\d{17,20}$/u),
  GITHUB_TOKEN: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GOOGLE_SAFE_BROWSING_API_KEY: z.string().optional(),
  PREMIUM_GUILD_IDS: z.string().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("production"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  DATABASE_PATH: z.string().min(1).default("./data/programming-bot.sqlite"),
});
export type Env = z.infer<typeof schema>;
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  return schema.parse(source);
}
