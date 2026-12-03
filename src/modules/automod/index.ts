import { Events, type Client } from "discord.js";
import { evaluateAutomod } from "./policy";
import { logger } from "../../core/logger";
export function registerAutomod(client: Client): void {
  client.on(Events.MessageCreate, (message) => { void evaluateAutomod(message).catch((error: unknown) => logger.error({ err: error }, "Automod handler failed")); });
  client.on(Events.MessageUpdate, (_oldMessage, newMessage) => {
    if (newMessage.partial) return;
    void evaluateAutomod(newMessage).catch((error: unknown) => logger.error({ err: error }, "Automod edit handler failed"));
  });
}
