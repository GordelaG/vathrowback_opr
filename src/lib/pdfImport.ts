import type { Worker, PSM } from 'tesseract.js';
import type { ImportedReport, PdfPageText, PdfWord, ReadRegion } from '../../shared/reports';
import { identifyReport, parseReport, planReadRegions } from './reportParser';
import { assetUrl } from './assets';
import { abortable } from './abortable';

export interface ImportProgress { fileName: string; fileIndex: number; fileCount: number; page: number; pages: number; message: string; }
export interface ImportResult { reports: ImportedReport[]; errors: string[]; }
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_PAGES = 40;

export function prepareNumberImage(canvas: HTMLCanvasElement, region: ReadRegion): HTMLCanvasElement {
  const crop = document.createElement('canvas');
  crop.width = Math.ceil(region.width) + 24;
  crop.height = Math.ceil(region.height) + 16;
  const ctx = crop.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, crop.width, crop.height);
  ctx.drawImage(canvas, region.x, region.y, region.width, region.height, 12, 8, region.width, region.height);
  const pixels = ctx.getImageData(0, 0, crop.width, crop.height);
  const table = !region.key.startsWith('metric:') || /event|normal/.test(region.key);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const [r, g, b] = [pixels.data[i], pixels.data[i + 1], pixels.data[i + 2]];
    // Table numbers are black over colored bars. KPI numbers themselves are blue.
    const dark = table ? r < 85 && g < 85 && b < 85 : r * 0.299 + g * 0.587 + b * 0.114 < 170;
    const value = dark ? 0 : 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
  }
  ctx.putImageData(pixels, 0, 0);
  return crop;
}

export async function importPdfFiles(files: File[], onProgress: (progress: ImportProgress) => void, signal: AbortSignal): Promise<ImportResult> {
  if (!files.length) throw new Error('Selecione pelo menos um PDF.');
  if (files.length > 7) throw new Error('Selecione no máximo sete PDFs, um de cada tipo.');
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default;
  let ocrWorker: Worker | null = null;
  let activePdf: { destroy(): Promise<void> } | null = null;
  const checkAbort = () => { if (signal.aborted) throw new DOMException('Importação cancelada.', 'AbortError'); };
  const cancel = () => { void activePdf?.destroy(); void ocrWorker?.terminate(); ocrWorker = null; };
  signal.addEventListener('abort', cancel, { once: true });
  const reports: ImportedReport[] = [];
  const errors: string[] = [];
  try {
    for (let fi = 0; fi < files.length; fi++) {
      checkAbort();
      const file = files[fi];
      const notify = (page: number, pages: number, message: string) => onProgress({ fileName: file.name, fileIndex: fi + 1, fileCount: files.length, page, pages, message });
      try {
        if (!/\.pdf$/i.test(file.name) || file.size > MAX_FILE_BYTES) throw new Error('Use um PDF com até 50 MB.');
        notify(0, 0, 'Abrindo relatório');
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes('%PDF-')) throw new Error('O arquivo não possui uma estrutura PDF válida.');
        const loading = pdfjs.getDocument({ data: bytes, useWasm: true, standardFontDataUrl: assetUrl('ocr/standard_fonts/'), cMapUrl: assetUrl('ocr/cmaps/'), cMapPacked: true, wasmUrl: assetUrl('ocr/wasm/') });
        activePdf = loading;
        const doc = await abortable(loading.promise, signal);
        checkAbort();
        if (doc.numPages > MAX_PAGES) throw new Error(`O relatório excede o limite de ${MAX_PAGES} páginas.`);
        const pages: PdfPageText[] = [];
        for (let n = 1; n <= doc.numPages; n++) {
          checkAbort();
          notify(n, doc.numPages, 'Lendo página');
          const page = await doc.getPage(n);
          // Cap pixel count even if a malformed PDF declares an enormous page.
          const original = page.getViewport({ scale: 1 });
          const scale = Math.min(3, 2600 / Math.max(original.width, original.height));
          const viewport = page.getViewport({ scale });
          const content = await page.getTextContent();
          const nativeWords: PdfWord[] = [];
          for (const item of content.items) {
            if (!('str' in item) || !item.str.trim()) continue;
            const position = pdfjs.Util.transform(viewport.transform, item.transform);
            const fontHeight = Math.hypot(position[2], position[3]);
            let offset = 0;
            for (const part of item.str.split(/(\s+)/)) {
              const width = item.width * scale * part.length / item.str.length;
              if (part.trim()) nativeWords.push({ text: part, x0: position[4] + offset, y0: position[5] - fontHeight, x1: position[4] + offset + width, y1: position[5], confidence: 100 });
              offset += width;
            }
          }
          let canvas: HTMLCanvasElement | null = null;
          const nativeText = nativeWords.map(w => w.text).join(' ');
          let extracted: PdfPageText;
          if (nativeText.length >= 100) {
            extracted = { page: n, width: viewport.width, height: viewport.height, text: nativeText, words: nativeWords, method: 'text' };
          } else {
            notify(n, doc.numPages, 'Lendo imagem com OCR');
            if (!ocrWorker) {
              const { createWorker } = await import('tesseract.js');
              ocrWorker = await abortable(createWorker('por+eng', 1, { workerPath: assetUrl('ocr/worker.min.js'), corePath: assetUrl('ocr/'), langPath: assetUrl('ocr/'), workerBlobURL: false }).then(worker => {
                if (signal.aborted) void worker.terminate();
                return worker;
              }), signal);
              checkAbort();
            }
            canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            await page.render({ canvas, viewport }).promise;
            const reader = ocrWorker;
            if (!reader) throw new DOMException('Importação cancelada.', 'AbortError');
            await abortable(reader.setParameters({ tessedit_pageseg_mode: '3' as PSM, tessedit_char_whitelist: '', preserve_interword_spaces: '1', user_defined_dpi: String(Math.round(72 * scale)) }), signal);
            const { data } = await abortable(reader.recognize(canvas, {}, { text: true, blocks: true }), signal);
            checkAbort();
            const words = (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(w => ({ text: w.text, confidence: w.confidence, ...w.bbox })))));
            extracted = { page: n, width: viewport.width, height: viewport.height, text: data.text, words, method: 'ocr', readings: {} };
          }
          pages.push(extracted);
          const kind = identifyReport(pages);
          if (n === 1 && !kind) throw new Error('Modelo não reconhecido. Envie um dos relatórios da VATSIM Brasil.');
          if (canvas && ocrWorker && kind) {
            notify(n, doc.numPages, 'Conferindo células numéricas');
            await abortable(ocrWorker.setParameters({ tessedit_pageseg_mode: '7' as PSM, tessedit_char_whitelist: '0123456789.,%+-', preserve_interword_spaces: '0' }), signal);
            for (const region of planReadRegions(kind, extracted)) {
              checkAbort();
              const crop = prepareNumberImage(canvas, region);
              const { data } = await abortable(ocrWorker.recognize(crop, {}, { text: true }), signal);
              extracted.readings![region.key] = { text: data.text.trim(), confidence: data.confidence };
              crop.width = crop.height = 0;
            }
          }
          if (canvas) canvas.width = canvas.height = 0;
          page.cleanup();
        }
        const parsed = parseReport(file.name, pages);
        if (reports.some(r => r.kind === parsed.kind)) throw new Error('Já existe um relatório deste tipo no lote. Selecione apenas uma versão de cada relatório.');
        reports.push(parsed);
      } catch (err) {
        checkAbort();
        const message = err instanceof Error ? err.message : String(err);
        errors.push(`${file.name}: ${/password/i.test(message) ? 'PDF protegido por senha. Exporte uma cópia sem senha.' : message}`);
      } finally {
        await activePdf?.destroy().catch(() => undefined);
        activePdf = null;
      }
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    await ocrWorker?.terminate();
  }
  checkAbort();
  return { reports, errors };
}
