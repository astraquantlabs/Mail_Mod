import { basicCommands } from "../commands/basic";
import { CommandRegistry } from "./command-registry";
import { createHelpCommand } from "../commands/help";
import { honeypotCommand } from "../commands/honeypot";
import { moderationCommand } from "../commands/moderation";
import { programmingCommand } from "../commands/programming";
import { gamesCommand } from "../commands/games";
import { snowballCommand } from "../commands/snowball";
import { setupCommand } from "../commands/setup";
import { modmailCommand } from "../commands/modmail";
import { securityCommand } from "../commands/security";
import { announceCommand } from "../commands/announce";
import { automodCommand } from "../commands/automod";
import { blwordCommand } from "../commands/blword";

export function buildRegistry(): CommandRegistry {
  const registry = new CommandRegistry();
  const commands = [
    ...basicCommands.map(command => ({ command, category: "Basic" as const })),
    { command: honeypotCommand, category: "AntiRaid" },
    { command: moderationCommand, category: "Moderation" },
    { command: programmingCommand, category: "Basic" },
    { command: gamesCommand, category: "Fun" },
    { command: snowballCommand, category: "Fun" },
    { command: setupCommand, category: "ServerAdmin" },
    { command: modmailCommand, category: "Moderation" },
    { command: securityCommand, category: "AntiRaid" },
    { command: announceCommand, category: "ServerAdmin" },
    { command: automodCommand, category: "ServerAdmin" },
    { command: blwordCommand, category: "ServerAdmin" },
  ] as const;
  for (const item of commands) registry.register({ ...item.command, category: item.category });
  registry.register(createHelpCommand(registry));
  return registry;
}
