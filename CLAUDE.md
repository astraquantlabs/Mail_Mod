# Programming Bot Engineering Rules

- Bun 1.4+, TypeScript strict mode, discord.js v14, bun:sqlite, Zod, Pino.
- Single process; no dashboard, Redis, PostgreSQL, or sharding.
- Keep memory bounded for a 356 MB host. No unbounded maps, queues, timers, or caches.
- Use small modules, a shared command registry/dispatcher, repositories, and numbered SQL migrations.
- All secrets are environment variables. Never commit .env, tokens, or real IDs.
- Modmail must never use the translation system.
- Honeypot is explicitly configured and must fail safely when channel permissions/hierarchy prevent enforcement.
- Add tests before implementing behavior. Run bun test, bun run typecheck, and bun run lint.
- Never claim verification unless commands or CI actually ran. No placeholders or fake features.
- Use prepared SQL statements and Zod validation at external boundaries.
