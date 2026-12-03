export function parsePrefixMessage(message, prefix = '!') {
  if (!message || message.author?.bot || !message.guild || typeof message.content !== 'string') {
    return null;
  }
  if (typeof prefix !== 'string' || prefix.length === 0 || !message.content.startsWith(prefix)) {
    return null;
  }

  const input = message.content.slice(prefix.length).trim();
  if (!input) return null;

  const separator = input.search(/\s/u);
  const name = (separator === -1 ? input : input.slice(0, separator)).toLowerCase();
  const rawArgs = separator === -1 ? '' : input.slice(separator).trim();
  return Object.freeze({
    name,
    args: Object.freeze(rawArgs ? rawArgs.split(/\s+/u) : []),
    rawArgs,
  });
}
