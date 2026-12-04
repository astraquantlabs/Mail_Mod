import type { BotCommand } from "./command-types";

export class CommandRegistry {
  private readonly commands = new Map<string, BotCommand>();

  register(command: BotCommand): void {
    const keys = [command.name, ...(command.aliases ?? [])].map(value => value.toLowerCase());
    for (const key of keys) {
      if (this.commands.has(key)) throw new Error("Duplicate command or alias: " + key);
    }
    for (const key of keys) this.commands.set(key, command);
  }

  resolve(name: string): BotCommand | undefined {
    return this.commands.get(name.toLowerCase());
  }

  all(): BotCommand[] {
    return [...new Set(this.commands.values())].sort((a, b) => a.name.localeCompare(b.name));
  }

  categories(): string[] {
    return [...new Set(this.all().map(command => command.category))].sort((a, b) => a.localeCompare(b));
  }
}
