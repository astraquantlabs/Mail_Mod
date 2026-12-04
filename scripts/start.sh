#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v bun >/dev/null 2>&1; then
  echo "ERROR: Bun is not installed or is not on PATH." >&2
  exit 1
fi

for required in package.json src/index.ts; do
  if [[ ! -f "$required" ]]; then
    echo "ERROR: $required is missing from $ROOT." >&2
    echo "Ensure the repository root contains both package.json and src/." >&2
    exit 1
  fi
done

if [[ ! -d node_modules/discord.js ]]; then
  echo "discord.js is not installed; installing production dependencies..."
  bun install --production
fi

exec bun run start
