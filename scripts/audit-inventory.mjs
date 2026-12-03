import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import process from 'node:process';

/** Return source paths that have no matching feature-parity inventory entry. */
export function findMissingEntries(sourcePaths, inventoryPaths) {
  if (!Array.isArray(sourcePaths) || !Array.isArray(inventoryPaths)) {
    throw new TypeError('sourcePaths and inventoryPaths must be arrays');
  }
  const inventoried = new Set(inventoryPaths);
  return [...new Set(sourcePaths)].filter((path) => !inventoried.has(path)).sort();
}

/** Validate that every source path is represented in the migration inventory. */
export function auditInventory({ sourcePaths, inventoryPaths }) {
  const missing = findMissingEntries(sourcePaths, inventoryPaths);
  return { ok: missing.length === 0, missing };
}

export function extractPaths(markdown) {
  return [...markdown.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
}

export function runAudit(root = process.cwd()) {
  const manifestPath = resolve(root, 'docs/migration/source-manifest.json');
  const matrixPath = resolve(root, 'docs/migration/feature-parity-matrix.md');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const matrix = readFileSync(matrixPath, 'utf8');
  const result = auditInventory({
    sourcePaths: manifest.sourcePaths,
    inventoryPaths: extractPaths(matrix),
  });

  if (!result.ok) {
    const missingPaths = result.missing.map((path) => `- ${path}`).join('\n');
    process.stderr.write(`Missing feature inventory entries:\n${missingPaths}\n`);
    return 1;
  }
  process.stdout.write(
    `Feature inventory complete: ${manifest.sourcePaths.length} source paths checked.\n`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = runAudit();
}
