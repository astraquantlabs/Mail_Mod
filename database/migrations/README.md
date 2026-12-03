# Application SQL migrations

Put reviewed, immutable SQL migration files here using this format: `000001_create_core_tables.sql`.

Rules:
- Exactly six numeric version digits followed by a descriptive lowercase name.
- Never edit a migration after it has been applied; create a new migration instead.
- Each migration runs in its own PostgreSQL transaction.
- The runner takes a PostgreSQL advisory lock and verifies SHA-256 checksums.
- Migrations are never applied automatically during bot startup.
- Do not copy existing Supabase migration files here until the schema conflict audit is complete.

This directory is intentionally empty until the canonical guild registry and RLS ownership model are agreed and tested.
