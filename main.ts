// Kamar Lentera Terakhir — make.fun escape-room entrypoint (Node 22+, stdlib only).
//
// The playable game is the static site under game/ (index.html + ES modules,
// canvas 2D, no network, no external assets). This program hands it in: it
// copies game/ and screenshots/ next to this file into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes dossier.json
// with the vendored make.fun library so the judge can read the entry.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Local play:   node serve.ts   ->  http://localhost:8080

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps mirror the scorer's gate: at most 4 screenshots of 256 KiB each,
// a bounded game/ tree, and a text budget for the dossier summary.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyInto(name: string): void {
  const source = join(repoRoot, name);
  if (!existsSync(source)) throw new Error(`main.ts: ${name}/ is missing beside main.ts`);
  cpSync(source, join(outputDir, name), { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyInto('game');
copyInto('screenshots');

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`main.ts: game/, screenshots/ and dossier.json (${dossier.length} bytes) written to ${outputDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused — ${err.message}`);
    console.error('main.ts: fix the named cap locally (screenshots: max 4 files, each at most 262144 bytes) and re-run.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
