import fs from 'node:fs';
import path from 'node:path';
import { getSavedPeriodConfig, loadRetrospectivaEdition } from '../server/db.ts';
import { createPreset2025State } from '../shared/preset2025.ts';

const argYear = Number(process.argv[2]);
const cfg = getSavedPeriodConfig();
const year = Number.isFinite(argYear) && argYear > 2000 ? argYear : cfg.year;

const state = loadRetrospectivaEdition(year) ?? createPreset2025State();

const outDir = path.resolve(process.cwd(), 'public', 'data');
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'retrospectiva.json');

fs.writeFileSync(outPath, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
console.log(`Exported Retrospectiva ${state.config.year} (${state.slides.length} slides) -> ${outPath}`);
