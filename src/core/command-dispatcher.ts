import type { CommandContext } from "./command-types";
import { CommandRegistry } from "./command-registry";
import { hasAccess } from "./permission-guard";
import { Cooldowns } from "./cooldowns";
export const UNAUTHORIZED_SETUP_MESSAGE = "Nice try! I wish you had done hard-work like this.";
export class CommandDispatcher {
  constructor(private readonly registry: CommandRegistry, private readonly cooldowns = new Cooldowns()) {}
  async dispatch(name: string, context: CommandContext): Promise<void> {
    const command = this.registry.resolve(name);
    if (!command) { await context.reply("Unknown command. Use help to see available commands."); return; }
    if (!hasAccess(command.access, context.member)) {
      await context.reply(command.access === "admin" ? UNAUTHORIZED_SETUP_MESSAGE : "You do not have permission to use this command."); return;
    }
    const wait = this.cooldowns.check(command.name + ":" + context.userId + ":" + (context.guildId ?? "dm"), command.cooldownMs ?? 0);
    if (wait > 0) { await context.reply("Please wait " + Math.ceil(wait / 1000) + "s before using this command again."); return; }
    await command.execute(context);
  }
}
