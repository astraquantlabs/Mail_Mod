const COMMAND_NAME = /^[a-z0-9][a-z0-9-]{0,31}$/u;\nconst COMMAND_ACCESS = new Set(['member', 'staff', 'manager', 'dashboard_only']);

export function createCommandRegistry() {
  const commands = new Map();
  const canonical = new Map();

  function register(definition) {
    if (!definition || typeof definition !== 'object') {
      throw new TypeError('Command definition must be an object');
    }
    const name = typeof definition.name === 'string' ? definition.name.toLowerCase() : '';
    if (!COMMAND_NAME.test(name)) {
      throw new TypeError('Command name must be 1-32 lowercase letters, numbers or hyphens');
    }
    if (typeof definition.description !== 'string' || !definition.description.trim()) {
      throw new TypeError('Command description is required');
    }
    if (!COMMAND_ACCESS.has(definition.access)) {\n      throw new TypeError('Command access must be member, staff, manager or dashboard_only');\n    }\n    if (typeof definition.execute !== 'function') {
      throw new TypeError('Command execute handler is required');
    }
    const aliases = definition.aliases ?? [];
    if (!Array.isArray(aliases) || aliases.some((alias) => typeof alias !== 'string')) {
      throw new TypeError('Command aliases must be an array of strings');
    }
    const keys = [name, ...aliases.map((alias) => alias.toLowerCase())];
    if (keys.some((key) => !COMMAND_NAME.test(key))) {
      throw new TypeError('Command aliases must be valid command names');
    }
    if (new Set(keys).size !== keys.length || keys.some((key) => commands.has(key))) {
      throw new Error('Command name or alias is already registered');
    }

    const command = Object.freeze({
      ...definition,
      name,
      aliases: Object.freeze([...aliases].map((alias) => alias.toLowerCase())),
    });
    canonical.set(name, command);
    for (const key of keys) commands.set(key, command);
    return command;
  }

  return Object.freeze({
    register,
    get: (name) => commands.get(String(name).toLowerCase()),
    list: () => Object.freeze([...canonical.values()]),
  });
}
