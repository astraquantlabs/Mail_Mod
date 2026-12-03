export type ParsedCommand = { kind: "command"; name: string; args: string[] } | { kind: "help" } | { kind: "none" };
function tokenize(input: string): string[] { return input.trim().split(/\s+/u).filter(Boolean); }
export function parsePrefix(content: string, prefix: string): ParsedCommand {
  if (!content.startsWith(prefix)) return { kind: "none" };
  const [name, ...args] = tokenize(content.slice(prefix.length));
  return name ? { kind: "command", name: name.toLowerCase(), args } : { kind: "help" };
}
export function parseMention(content: string, botId: string): ParsedCommand {
  const match = content.match(/^<@!?(\d+)>\s*([\s\S]*)$/u);
  if (!match || match[1] !== botId) return { kind: "none" };
  const [name, ...args] = tokenize(match[2] ?? "");
  return name ? { kind: "command", name: name.toLowerCase(), args } : { kind: "help" };
}
