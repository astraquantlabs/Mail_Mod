#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v bun >/dev/null 2>&1; then
  echo "ERROR: Bun is not installed or is not on PATH." >&2
  echo "Install Bun 1.4.5 or newer, then run this script again." >&2
  exit 1
fi

version="$(bun --version)"
if [[ ! "$version" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+) ]]; then
  echo "ERROR: Could not parse Bun version: $version" >&2
  exit 1
fi
major="${BASH_REMATCH[1]}"
minor="${BASH_REMATCH[2]}"
patch="${BASH_REMATCH[3]}"
if (( major < 1 || (major == 1 && minor < 4) || (major == 1 && minor == 4 && patch < 5) )); then
  echo "ERROR: Bun 1.4.5 or newer is required; found $version." >&2
  exit 1
fi

for required in package.json src/index.ts .env.example; do
  if [[ ! -f "$required" ]]; then
    echo "ERROR: $required is missing. Run this installer from a complete repository checkout." >&2
    exit 1
  fi
done

echo "Installing production dependencies in $ROOT"
bun install --production

mkdir -p data
echo "Installation complete."
echo "Next: set DISCORD_TOKEN and DISCORD_APPLICATION_ID in your hosting panel or .env."
echo "Then start the bot with: bun run start"
