import pino from "pino";
import { env } from "../config/runtime";
export const logger = pino({
  level: env.LOG_LEVEL,
  redact: { paths: ["DISCORD_TOKEN", "token", "authorization", "headers.authorization"], censor: "[REDACTED]" },
  base: { service: "programming-bot" },
});
