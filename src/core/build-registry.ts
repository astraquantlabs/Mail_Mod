import { CommandRegistry } from "./command-registry";
import { pingCommand } from "../commands/ping";
import { createHelpCommand } from "../commands/help";
import { honeypotCommand } from "../commands/honeypot";
import { moderationCommand } from "../commands/moderation";
import { programmingCommand } from "../commands/programming";
import { gamesCommand } from "../commands/games";
import { snowballCommand } from "../commands/snowball";
import { setupCommand } from "../commands/setup";
import { modmailCommand } from "../commands/modmail";
import { securityCommand } from "../commands/security";
export function buildRegistry():CommandRegistry{
 const registry=new CommandRegistry();
 for(const command of [pingCommand,honeypotCommand,moderationCommand,programmingCommand,gamesCommand,snowballCommand,setupCommand,modmailCommand,securityCommand])registry.register(command);
 registry.register(createHelpCommand(registry));return registry;
}
