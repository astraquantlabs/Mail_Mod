# Architecture correction: Supabase PostgreSQL replaces SQLite

The initial implementation plan described SQLite. That choice is superseded by the user's later decision to use Supabase PostgreSQL for a centrally managed multi-server dashboard.

Current architecture:
- Go owns the Discord gateway bot, dashboard HTTP server, API, command services, and background tasks.
- Supabase Auth uses Discord as the configured identity provider. Supabase performs the provider callback; Go validates Supabase-issued user sessions and enforces authorization.
- Supabase PostgreSQL is the shared persistent store. The migration under `supabase/migrations/` defines guild ownership/membership, settings, applications, and audit events with RLS.
- Browser/user-scoped reads and writes must use the authenticated user's access token so RLS applies. The Supabase secret/service key is server-only and bypasses RLS; reserve it for narrowly scoped trusted administration.
- Every guild-scoped operation must verify approved + installed guild status and the authenticated user's membership/management role. A browser-supplied guild ID is never proof of access.
- Go templates + HTMX remain the dashboard approach. No Node runtime is required.
- Submitted code remains in a separate isolated runner, never in the bot/dashboard process.

User-owned setup tasks: create/configure Supabase project, add Discord provider credentials and callback allowlists, apply SQL migration, add the global owner record after first successful sign-in, supply secrets to hosting, and perform final manual Discord login / live integration testing.

Agent-owned implementation tasks: Go bot and command port, dashboard and Supabase integration code, schema/migration authoring, RLS policy authoring, invitation workflow, guild isolation, documentation, automated tests, and verification. No deployment is authorized.
