// Emberfall Duels hand-in program (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ into the output
// directory (/output in the grader, $MAKEFUN_OUTPUT_DIR locally) and
// writes dossier.json there with the vendored make.fun library, so the
// judge reads exactly the game and screenshots shipped here.
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The gate's caps: dossier text, screenshot count/size, game tree size.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
writeFileSync(join(out, "dossier.json"), buildDossier(out, caps));
console.log(`Emberfall Duels handed in: game/, screenshots/ and dossier.json written to ${out}`);
