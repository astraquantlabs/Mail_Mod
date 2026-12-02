# Project architecture and work split

## Agent implementation scope
- Port the Python bot's documented features and commands to the private Go edition.
- Build the Go dashboard, APIs, guild selector, invitation workflow, and owner controls.
- Author the Supabase PostgreSQL migration and RLS policies.
- Implement secure Supabase Auth session validation and server-side authorization.
- Add tests and operational documentation.
- Keep the public Python repository unchanged and do not deploy.

## User setup and final verification scope
- Create the Supabase project and configure Discord as its Auth provider.
- Apply every SQL migration in `supabase/migrations/` exactly once, in filename order, using the Supabase CLI. Do not apply only the initial schema; later migrations add required tables, RLS guards, audit triggers, and moderation storage.
- Add the first global-owner row after signing in, using the UUID from Supabase Auth.
- Supply runtime secrets through hosting environment settings, never through Git.
- Test Discord sign-in, server selection, cross-server isolation, commands, and final live bot behavior.

## Runtime architecture
- Go bot + Go dashboard/API in one application.
- Supabase Auth for Discord sign-in; Supabase PostgreSQL for persistence.
- PostgreSQL RLS for authenticated user-scoped data access.
- Server-only service credentials are never sent to browsers.
- Separate network-restricted code runner for execution features.
- Go templates + HTMX; no Node build/runtime dependency.

## Multi-server isolation
Every guild configuration row is keyed by its Discord guild ID. The backend verifies that the guild is approved and installed and that the signed-in user has a verified management membership before every read or mutation. RLS independently enforces the user-to-guild relationship. A user who can manage Guild A must not gain access to Guild B by changing a URL, form field, or API payload.
