// Button & Broom — Aurora Curling. Entry program for make.fun's curling bounty (Node 22+,
// standard library only). The game itself is the static site under game/ (plain ES modules on a
// canvas, no build step, no network); this program hands it in: it copies game/ and screenshots/
// from beside this file into the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR
// elsewhere) and writes dossier.json there with the vendored make.fun library, which is the
// summary the judge reads. Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The caps the scorer enforces; only text_max_bytes shapes the dossier bytes. */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy one shipped directory into the output, refusing to hand in a missing game/. */
function ship(name: string, required: boolean): void {
  const from = join(here, name);
  if (!existsSync(from)) {
    if (required) throw new Error(`${name}/ is missing beside main.ts; nothing to hand in`);
    mkdirSync(join(out, name), { recursive: true });
    return;
  }
  cpSync(from, join(out, name), { recursive: true });
}

/** Every file under `dir`, as [relative path, bytes], for the refusal report below. */
function walk(dir: string, prefix = ''): Array<[string, number]> {
  const found: Array<[string, number]> = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) found.push(...walk(join(dir, entry.name), rel));
    else if (entry.isFile()) found.push([rel, statSync(join(dir, entry.name)).size]);
    else found.push([rel, -1]); // a link or special file: reported, never shipped silently
  }
  return found;
}

/** Plain-language list of everything in the output that breaks a dossier cap. */
function refusalReport(): string[] {
  const problems: string[] = [];
  const shots = existsSync(join(out, 'screenshots')) ? walk(join(out, 'screenshots')) : [];
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    problems.push(`screenshots/: ${shots.length} files (need 3 or ${caps.screenshots.max})`);
  }
  for (const [name, bytes] of shots) {
    if (bytes > caps.screenshots.max_bytes) {
      problems.push(`screenshots/${name}: ${bytes} bytes (max ${caps.screenshots.max_bytes})`);
    }
  }
  const game = existsSync(join(out, 'game')) ? walk(join(out, 'game')) : [];
  if (game.length > caps.game_max_files) {
    problems.push(`game/: ${game.length} files (max ${caps.game_max_files})`);
  }
  const gameBytes = game.reduce((sum, [, bytes]) => sum + Math.max(0, bytes), 0);
  if (gameBytes > caps.game_max_bytes) {
    problems.push(`game/: ${gameBytes} bytes (max ${caps.game_max_bytes})`);
  }
  for (const [name, bytes] of game) {
    if (bytes < 0) problems.push(`game/${name}: a link or special file, not a plain file`);
    if (Buffer.byteLength(name) > caps.game_path_max_bytes) {
      problems.push(`game/${name}: path over ${caps.game_path_max_bytes} bytes`);
    }
  }
  if (!existsSync(join(out, 'game', 'index.html'))) {
    problems.push('game/index.html: missing, the game has no front door');
  }
  return problems;
}

mkdirSync(out, { recursive: true });
ship('game', true);
ship('screenshots', false);

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Button & Broom handed in: game/ + screenshots/ copied to ${out}, dossier.json ${dossier.length} bytes.`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`dossier refused: ${err.message}`);
  for (const problem of refusalReport()) console.error(`  - ${problem}`);
  process.exitCode = 1;
}
