// SALT TIDE — entry driver for make.fun's best-survival-game-20261130-2200.
// One job: hand the game in. It copies game/ and screenshots/ from this
// repository into the output directory and writes dossier.json there with
// buildDossier from vendor/makefun-game.ts, exactly as the kit requires.
// No network, no secrets, no reading outside this repository.

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

const gameDir = join(repoRoot, 'game');
const shotsDir = join(repoRoot, 'screenshots');
if (!existsSync(join(gameDir, 'index.html'))) fail('game/index.html is missing');
if (!existsSync(shotsDir)) fail('screenshots/ is missing');

// Clear only the output directory's contents, never the directory itself:
// the grading sandbox owns /output and the program's user cannot remove,
// rename or chmod it, so rmSync(outDir) dies with EACCES and exit 1.
// Entries are chmodded writable first: cpSync preserves the read-only
// modes of the repository, so a second run could not delete the first
// run's output without this.
function makeWritable(path: string): void {
  const stat = lstatSync(path);
  if (stat.isDirectory()) {
    for (const entry of readdirSync(path)) makeWritable(join(path, entry));
    chmodSync(path, 0o755);
  } else {
    chmodSync(path, 0o666);
  }
}
mkdirSync(outDir, { recursive: true });
for (const entry of readdirSync(outDir)) {
  const path = join(outDir, entry);
  makeWritable(path);
  rmSync(path, { recursive: true, force: true });
}
cpSync(gameDir, join(outDir, 'game'), { recursive: true });
cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`main.ts: handed in SALT TIDE — dossier.json ${dossier.length} bytes`);
