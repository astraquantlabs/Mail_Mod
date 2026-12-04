import { env } from "./config/runtime";
import { logger } from "./core/logger";
import { db } from "./database/connection";
import { migrateDatabase } from "./database/migrate";

async function main(): Promise<void> {
  // Do not statically import bot modules above this point: several prepare
  // SQLite statements and restore sessions during module evaluation.
  await migrateDatabase(db);

  const [
    discord,
    { CommandDispatcher },
    { buildRegistry },
    { registerMessageCreate },
    { registerInteractionCreate },
    { registerTranslationInteractions },
    { registerHoneypot },
    { registerAutomod },
    { registerAntiNuke },
    { registerAntiRaid },
    { registerModmail },
  ] = await Promise.all([
    import("discord.js"),
    import("./core/command-dispatcher"),
    import("./core/build-registry"),
    import("./events/message-create"),
    import("./events/interaction-create"),
    import("./modules/translation/interactions"),
    import("./modules/security/honeypot"),
    import("./modules/automod"),
    import("./modules/security/anti-nuke"),
    import("./modules/security/anti-raid"),
    import("./modules/modmail"),
  ]);

  const client = new discord.Client({
    intents: [
      discord.GatewayIntentBits.Guilds,
      discord.GatewayIntentBits.GuildMessages,
      discord.GatewayIntentBits.MessageContent,
      discord.GatewayIntentBits.GuildMembers,
      discord.GatewayIntentBits.GuildModeration,
      discord.GatewayIntentBits.GuildWebhooks,
      discord.GatewayIntentBits.DirectMessages,
    ],
    partials: [discord.Partials.Channel],
    allowedMentions: { parse: [], repliedUser: false },
  });

  const registry = buildRegistry();
  const dispatcher = new CommandDispatcher(registry);
  registerMessageCreate(client, dispatcher);
  registerInteractionCreate(client, dispatcher);
  registerTranslationInteractions(client);
  registerHoneypot(client);
  registerAutomod(client);
  registerAntiNuke(client);
  registerAntiRaid(client);
  registerModmail(client);

  client.once(discord.Events.ClientReady, ready =>
    logger.info({ user: ready.user.tag, guilds: ready.guilds.cache.size }, "Bot ready"),
  );

  let stopping = false;
  function shutdown(signal: string): void {
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, "Shutting down");
    client.destroy();
    db.close();
  }

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("unhandledRejection", (reason: unknown) => {
    logger.fatal({ err: reason }, "Unhandled promise rejection; shutting down to avoid running in an unknown state");
    process.exitCode = 1;
    shutdown("unhandledRejection");
  });
  process.once("uncaughtException", (error: Error) => {
    logger.fatal({ err: error }, "Uncaught exception; shutting down to avoid running in an unknown state");
    process.exitCode = 1;
    shutdown("uncaughtException");
  });

  await client.login(env.DISCORD_TOKEN);
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, "Bot startup failed");
  try {
    db.close();
  } catch {
    // The database may already have been closed during shutdown.
  }
  process.exitCode = 1;
});
