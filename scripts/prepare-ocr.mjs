import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readdirSync, cpSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const workerDir = path.dirname(require.resolve('tesseract.js/package.json'));
const workerRequire = createRequire(path.join(workerDir, 'package.json'));
const coreDir = path.dirname(workerRequire.resolve('tesseract.js-core/package.json'));
const out = path.resolve('public/ocr');
mkdirSync(out, { recursive: true });
copyFileSync(path.join(workerDir, 'dist/worker.min.js'), path.join(out, 'worker.min.js'));
for (const file of readdirSync(coreDir)) {
  if (/^tesseract-core.*\.(wasm|js)$/.test(file)) copyFileSync(path.join(coreDir, file), path.join(out, file));
}
for (const lang of ['por', 'eng']) {
  const dir = path.dirname(require.resolve(`@tesseract.js-data/${lang}/package.json`));
  copyFileSync(path.join(dir, `4.0.0_best_int/${lang}.traineddata.gz`), path.join(out, `${lang}.traineddata.gz`));
}
const pdfDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
for (const dir of ['standard_fonts', 'cmaps', 'wasm']) cpSync(path.join(pdfDir, dir), path.join(out, dir), { recursive: true });
console.log('PDF e OCR prontos: arquivos locais em public/ocr.');
