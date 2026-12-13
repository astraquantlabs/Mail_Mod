export type ParsedCommand =
  | { kind: "command"; name: string; args: string[]; rawArgs: string }
  | { kind: "help" }
  | { kind: "none" };

function tokenize(input: string): string[] {
  return input.trim().split(/\s+/u).filter(Boolean);
}

function commandResult(input: string): ParsedCommand {
  const trimmed = input.trimStart();
  const match = trimmed.match(/^(\S+)(?:\s+([\s\S]*))?$/u);
  if (!match) return { kind: "help" };
  const name = match[1]?.toLowerCase();
  if (!name) return { kind: "help" };
  const rawArgs = (match[2] ?? "").trimStart();
  return { kind: "command", name, args: tokenize(rawArgs), rawArgs };
}

export function parsePrefix(content: string, prefix: string): ParsedCommand {
  if (!content.startsWith(prefix)) return { kind: "none" };
  return commandResult(content.slice(prefix.length));
}

export function parseMention(content: string, botId: string): ParsedCommand {
  const match = content.match(/^<@!?(\d+)>\s*([\s\S]*)$/u);
  if (!match || match[1] !== botId) return { kind: "none" };
  return commandResult(match[2] ?? "");
}
