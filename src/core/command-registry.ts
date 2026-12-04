import type { BotCommand, HelpCategory } from "./command-types";

export type RegisteredCommand = BotCommand & { category: HelpCategory };

export class CommandRegistry {
  private readonly commands = new Map<string, RegisteredCommand>();

  register(command: BotCommand): void {
    const normalized: RegisteredCommand = { ...command, category: command.category ?? "Basic" };
    const keys = [normalized.name, ...(normalized.aliases ?? [])].map(value => value.toLowerCase());
    for (const key of keys) {
      if (this.commands.has(key)) throw new Error("Duplicate command or alias: " + key);
    }
    for (const key of keys) this.commands.set(key, normalized);
  }

  resolve(name: string): RegisteredCommand | undefined {
    return this.commands.get(name.toLowerCase());
  }

  all(): RegisteredCommand[] {
    return [...new Set(this.commands.values())].sort((a, b) => a.name.localeCompare(b.name));
  }

  categories(): HelpCategory[] {
    return [...new Set(this.all().map(command => command.category))].sort((a, b) => a.localeCompare(b));
  }
}
