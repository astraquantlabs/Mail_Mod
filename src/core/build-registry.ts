import { CommandRegistry } from "./command-registry";
import { pingCommand } from "../commands/ping";
import { createHelpCommand } from "../commands/help";
import { honeypotCommand } from "../commands/honeypot";
export function buildRegistry(): CommandRegistry {
  const registry = new CommandRegistry();
  registry.register(pingCommand);
  registry.register(honeypotCommand);
  registry.register(createHelpCommand(registry));
  return registry;
}
