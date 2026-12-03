export function isBotCommandMessage(content: string, prefix: string, botId: string): boolean {
  const trimmed = content.trimStart();
  if (prefix.length > 0 && trimmed.startsWith(prefix)) return true;
  return trimmed.startsWith("<@" + botId + ">") || trimmed.startsWith("<@!" + botId + ">");
}
