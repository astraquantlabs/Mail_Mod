#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if ! command -v bun >/dev/null 2>&1; then
  echo "ERROR: Bun is not installed or is not on PATH." >&2
  echo "Select a Bun runtime/image in your hosting panel. Node.js/npm are not a substitute for this Bun deployment." >&2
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
  if [[ ! -f "$ROOT/$required" ]]; then
    echo "ERROR: $ROOT/$required is missing." >&2
    echo "The complete repository must be in the working directory; do not upload only src/ or leave it nested one folder deeper." >&2
    exit 1
  fi
done

echo "Project root: $ROOT"
echo "Bun version: $version"
echo "Installing production dependencies..."
bun install --production

mkdir -p "$ROOT/data"
echo "Installation complete."
echo "Set DISCORD_TOKEN and DISCORD_APPLICATION_ID in the hosting panel."
echo "Entry point: $ROOT/src/index.ts"
