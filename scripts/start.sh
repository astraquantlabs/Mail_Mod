#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v bun >/dev/null 2>&1; then
  echo "ERROR: Bun is not installed or is not on PATH." >&2
  exit 1
fi

for required in package.json src/index.ts; do
  if [[ ! -f "$ROOT/$required" ]]; then
    echo "ERROR: $ROOT/$required is missing." >&2
    echo "Extract/clone the repository so package.json and src/ are in the same project root." >&2
    exit 1
  fi
done

if [[ ! -f "$ROOT/node_modules/discord.js/package.json" ]]; then
  echo "discord.js is missing; installing production dependencies in $ROOT..."
  bun install --production
fi

if [[ ! -f "$ROOT/node_modules/discord.js/package.json" ]]; then
  echo "ERROR: discord.js is still unavailable after installation." >&2
  echo "Check outbound network access, Bun install logs, and write permissions for $ROOT." >&2
  exit 1
fi

exec bun run src/index.ts
