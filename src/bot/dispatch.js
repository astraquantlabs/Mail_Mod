import { parsePrefixMessage } from './parse-prefix.js';

function findInputOption(options = []) {
  for (const option of options) {
    if (option.name === 'input' && option.value !== undefined) return String(option.value);
    const nested = findInputOption(option.options ?? []);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

export function createCommandDispatcher({ registry, prefix = '!', authorize, logger }) {
  if (!registry || typeof registry.get !== 'function') {
    throw new TypeError('Command registry is required');
  }
  if (typeof authorize !== 'function') {
    throw new TypeError('An explicit command authorization function is required');
  }
  if (!logger || typeof logger.error !== 'function') {
    throw new TypeError('Logger with an error method is required');
  }

  async function execute(command, context) {
    let decision;
    try {
      decision = await authorize({ command, ...context });
    } catch (error) {
      logger.error('Command authorization failed', {
        command: command.name,
        guildId: context.guildId,
        userId: context.userId,
        error,
      });
      return false;
    }
    if (decision !== true && decision?.allowed !== true) return false;
    try {
      await command.execute(context);
      return true;
    } catch (error) {
      logger.error('Command execution failed', {
        command: command.name,
        guildId: context.guildId,
        userId: context.userId,
        error,
      });
      return false;
    }
  }

  return Object.freeze({
    async handleMessage(message) {
      const parsed = parsePrefixMessage(message, prefix);
      if (!parsed) return false;
      const command = registry.get(parsed.name);
      if (!command) return false;
      return execute(command, {
        source: 'prefix',
        message,
        guildId: message.guild.id,
        guild: message.guild,
        member: message.member,
        channelId: message.channel.id,
        userId: message.author.id,
        args: parsed.args,
        rawArgs: parsed.rawArgs,
      });
    },

    async handleInteraction(interaction) {
      if (!interaction?.isChatInputCommand?.() || !interaction.guildId) return false;
      const command = registry.get(interaction.commandName);
      if (!command) return false;

      const raw =
        interaction.options?.getString?.('input') ??
        findInputOption(interaction.options?.data) ??
        '';
      const args = raw.trim() ? raw.trim().split(/\s+/u) : [];
      return execute(command, {
        source: 'slash',
        interaction,
        guildId: interaction.guildId,
        guild: interaction.guild,
        member: interaction.member,
        channelId: interaction.channelId,
        userId: interaction.user.id,
        args,
        rawArgs: raw,
      });
    },
  });
}
