import {
  formatDecimalBR,
  formatFooterLine,
  formatHoursBR,
  formatIntBR,
  formatPctBR,
  slideExportFilename,
} from '@shared/format';
import type {
  AirspaceLayersSlide,
  ArtFormat,
  AtcPositionType,
  AtcRankingSlide,
  ClosingSlide,
  CoverSlide,
  EditionMeta,
  FlightNetworkSlide,
  InfographicSlide,
  PanoramaSlide,
  PeakRecordsSlide,
  PilotsFleetSlide,
  PrimeTimeSlide,
  TeamSlide,
  TopAirportsSlide,
  TopRoutesSlide,
  TrainingSlide,
} from '@shared/types';
import { assetUrl } from './assets';

export const IG_WIDTH = 1080;
export const IG_HEIGHT = 1920;
export const DC_WIDTH = 1600;
export const DC_HEIGHT = 900;

export function getFormatDimensions(format: ArtFormat): { width: number; height: number } {
  return format === 'discord'
    ? { width: DC_WIDTH, height: DC_HEIGHT }
    : { width: IG_WIDTH, height: IG_HEIGHT };
}

export interface RenderOptions {
  format?: ArtFormat;
  showSafeZones?: boolean;
}

const FONT_SANS = '"Ubuntu Sans", system-ui, -apple-system, sans-serif';
const FONT_MONO = '"Ubuntu Sans Mono", ui-monospace, Consolas, monospace';

const C = {
  navyTop: '#050A2D',
  blueBot: '#0054DB',
  yellow: '#FEDF00',
  cyan: '#35C9F7',
  green: '#0DDB6E',
  purple: '#C4B5FD',
  white: '#FFFFFF',
  text88: 'rgba(255, 255, 255, 0.88)',
  text82: 'rgba(255, 255, 255, 0.82)',
  text74: 'rgba(255, 255, 255, 0.74)',
  text64: 'rgba(255, 255, 255, 0.64)',
  text56: 'rgba(255, 255, 255, 0.56)',
  text48: 'rgba(255, 255, 255, 0.48)',
  track: 'rgba(255, 255, 255, 0.09)',
  barMuted: 'rgba(255, 255, 255, 0.44)',
  barGreenGradStart: '#10C658',
  barYellowGradEnd: '#EAC315',
};

const ATC_COLORS: Record<AtcPositionType, string> = {
  APP: C.yellow,
  CTR: C.cyan,
  TWR: C.green,
  GND: C.purple,
};

function accentHex(name: 'yellow' | 'cyan' | 'green'): string {
  if (name === 'yellow') return C.yellow;
  if (name === 'cyan') return C.cyan;
  return C.green;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const resolved = assetUrl(src);
  const existing = imageCache.get(resolved);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Falha ao carregar imagem: ${resolved}`));
    img.src = resolved;
  });
  imageCache.set(resolved, p);
  return p;
}

export async function preloadInfographicAssets(): Promise<void> {
  try {
    if (typeof document !== 'undefined' && 'fonts' in document) {
      await Promise.allSettled([
        document.fonts.load(`400 28px ${FONT_SANS}`),
        document.fonts.load(`600 28px ${FONT_SANS}`),
        document.fonts.load(`700 32px ${FONT_SANS}`),
        document.fonts.load(`800 64px ${FONT_SANS}`),
        document.fonts.load(`400 24px ${FONT_MONO}`),
        document.fonts.load(`700 30px ${FONT_MONO}`),
      ]);
      await document.fonts.ready;
    }
    await loadImage('assets/vatbrz-logo.svg');
  } catch {
    // Non-blocking preload
  }
}

// ============================================================================
// DRAWING PRIMITIVES
// ============================================================================
function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawProgressBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  color: string,
): void {
  ctx.fillStyle = C.track;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const clamped = Math.max(0, Math.min(1, ratio));
  const fillW = clamped > 0 ? Math.max(h, Math.round(w * clamped)) : 0;
  if (fillW > 0) {
    ctx.fillStyle = color;
    roundRect(ctx, x, y, fillW, h, h / 2);
    ctx.fill();
  }
}

function drawHorizontalRule(ctx: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.05)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, 1.5);
}

function drawVerticalDivider(ctx: CanvasRenderingContext2D, x: number, y: number, h: number): void {
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.04)');
  grad.addColorStop(0.2, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(0.8, 'rgba(255, 255, 255, 0.18)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0.04)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, 1.5, h);
}

interface TextRun {
  text: string;
  color?: string;
  weight?: number;
  mono?: boolean;
}

function drawRunsLine(
  ctx: CanvasRenderingContext2D,
  runs: TextRun[],
  x: number,
  y: number,
  fontSize: number,
  defaultWeight = 800,
  defaultColor = C.white,
): number {
  let cursor = x;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const run of runs) {
    if (!run.text) continue;
    const family = run.mono ? FONT_MONO : FONT_SANS;
    ctx.font = `${run.weight ?? defaultWeight} ${fontSize}px ${family}`;
    ctx.fillStyle = run.color ?? defaultColor;
    ctx.fillText(run.text, cursor, y);
    cursor += ctx.measureText(run.text).width;
  }
  return cursor;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawSubtitle(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  fontSize: number,
  lineHeight: number,
  color = C.text82,
): number {
  ctx.font = `400 ${fontSize}px ${FONT_SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const lines = wrapLines(ctx, text, maxWidth);
  lines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lineHeight));
  return y + Math.max(0, lines.length - 1) * lineHeight;
}

function drawTrackedMono(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fontSize: number,
  color: string,
  letterSpacing = 2.2,
  align: CanvasTextAlign = 'left',
): void {
  ctx.save();
  ctx.font = `700 ${fontSize}px ${FONT_MONO}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  const upper = text.toUpperCase();
  const chars = [...upper];
  let totalW = 0;
  const widths = chars.map((ch) => {
    const w = ctx.measureText(ch).width;
    totalW += w;
    return w;
  });
  totalW += Math.max(0, chars.length - 1) * letterSpacing;
  let cursor = align === 'right' ? x - totalW : align === 'center' ? x - totalW / 2 : x;
  ctx.textAlign = 'left';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, cursor, y);
    cursor += widths[idx] + letterSpacing;
  });
  ctx.restore();
}

function fitTextSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  baseSize: number,
  maxWidth: number,
  weight = 800,
  mono = false,
): number {
  let size = baseSize;
  const family = mono ? FONT_MONO : FONT_SANS;
  while (size > 24) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function drawFlightArc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const startX = x + 10;
  const startY = y + h - 10;
  const endX = x + w - 10;
  const endY = y + h - 12;
  const ctrlX = x + w / 2;
  const ctrlY = y - 10;

  ctx.save();
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([9, 7]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = C.cyan;
  ctx.beginPath();
  ctx.arc(startX, startY, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = C.yellow;
  ctx.beginPath();
  ctx.arc(endX, endY, 6, 0, Math.PI * 2);
  ctx.fill();

  // Midpoint plane chevron at t=0.5 of quadratic curve
  const midX = 0.25 * startX + 0.5 * ctrlX + 0.25 * endX;
  const midY = 0.25 * startY + 0.5 * ctrlY + 0.25 * endY;
  ctx.fillStyle = C.yellow;
  ctx.beginPath();
  ctx.moveTo(midX + 12, midY);
  ctx.lineTo(midX - 10, midY - 9);
  ctx.lineTo(midX - 5, midY);
  ctx.lineTo(midX - 10, midY + 9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawDonut(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  thickness: number,
  pct: number,
  accentColor = C.yellow,
  bottomLabel = 'DOS VOOS',
): void {
  ctx.save();
  ctx.lineWidth = thickness;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  const clamped = Math.max(0, Math.min(100, pct)) / 100;
  if (clamped > 0) {
    ctx.strokeStyle = accentColor;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamped);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${Math.round(radius * 0.62)}px ${FONT_SANS}`;
  ctx.fillStyle = accentColor;
  ctx.fillText(formatPctBR(pct, 0), cx, cy - radius * 0.11);

  ctx.font = `700 ${Math.max(12, Math.round(radius * 0.19))}px ${FONT_SANS}`;
  ctx.fillStyle = C.text88;
  ctx.fillText(bottomLabel, cx, cy + radius * 0.31);
  ctx.restore();
}

function heatColors(v: number): { bg: string; fg: string; weight: number } {
  if (v >= 2.4) return { bg: C.yellow, fg: C.navyTop, weight: 800 };
  if (v >= 1.9) return { bg: C.green, fg: C.navyTop, weight: 800 };
  if (v >= 1.4) return { bg: 'rgba(13, 219, 110, 0.44)', fg: C.white, weight: 700 };
  if (v >= 0.9) return { bg: 'rgba(53, 201, 247, 0.28)', fg: C.white, weight: 600 };
  return { bg: 'rgba(255, 255, 255, 0.08)', fg: 'rgba(255, 255, 255, 0.58)', weight: 500 };
}

function drawBottomBar(ctx: CanvasRenderingContext2D, w: number, h: number, barH: number): void {
  const y = h - barH;
  const grad = ctx.createLinearGradient(0, y + barH / 2, w, y + barH / 2);
  grad.addColorStop(0, C.barGreenGradStart);
  grad.addColorStop(1, C.barYellowGradEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, w, barH);
}

async function drawVatbrzLogo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
): Promise<void> {
  try {
    const logo = await loadImage('assets/vatbrz-logo.svg');
    const height = Math.round(width * (167 / 501));
    ctx.drawImage(logo, x, y, width, height);
  } catch {
    // ignore if unavailable
  }
}

// ============================================================================
// BASE BACKGROUNDS (CLEAN GRADIENT + CLEAN RADAR ARCS WITHOUT STAR TIP)
// ============================================================================
async function drawInstagramChrome(
  ctx: CanvasRenderingContext2D,
  meta: EditionMeta,
  slide: InfographicSlide,
): Promise<void> {
  const grad = ctx.createLinearGradient(0, 477.867, 0, IG_HEIGHT);
  grad.addColorStop(0, C.navyTop);
  grad.addColorStop(1, C.blueBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, IG_WIDTH, IG_HEIGHT);

  // Clean Top-Right Radar Arcs (no clipped star tip)
  const cx = -1535 + 436.76 * 6;
  const cy = -465 + 71.0 * 6;
  const rings: Array<[number, number]> = [
    [7.07 * 6, 0.95],
    [21.22 * 6, 0.82],
    [35.36 * 6, 0.62],
    [49.5 * 6, 0.4],
    [63.65 * 6, 0.22],
  ];
  ctx.save();
  ctx.lineWidth = 1.05 * 6;
  for (const [r, op] of rings) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${op})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Footer source line + VATBRZ logo with green stars + 27px bottom bar
  const footerText = formatFooterLine(meta, slide);
  let footerSize = 21;
  while (footerSize > 15) {
    ctx.font = `400 ${footerSize}px ${FONT_SANS}`;
    if (ctx.measureText(footerText).width <= IG_CW) break;
    footerSize -= 1;
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(footerText, IG_WIDTH / 2, 1732);

  await drawVatbrzLogo(ctx, Math.round((IG_WIDTH - 328) / 2), 1756, 328);
  drawBottomBar(ctx, IG_WIDTH, IG_HEIGHT, 27);
}

async function drawDiscordChrome(
  ctx: CanvasRenderingContext2D,
  meta: EditionMeta,
  slide: InfographicSlide,
): Promise<void> {
  const grad = ctx.createLinearGradient(0, 224, 0, DC_HEIGHT);
  grad.addColorStop(0, C.navyTop);
  grad.addColorStop(1, C.blueBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, DC_WIDTH, DC_HEIGHT);

  // Clean Top-Right Radar Arcs (no clipped star tip)
  const cx = -690 + 436.76 * 5.2;
  const cy = -370 + 71.0 * 5.2;
  const rings: Array<[number, number]> = [
    [7.07 * 5.2, 0.9],
    [21.22 * 5.2, 0.72],
    [35.36 * 5.2, 0.48],
    [49.5 * 5.2, 0.3],
    [63.65 * 5.2, 0.16],
  ];
  ctx.save();
  ctx.lineWidth = 0.95 * 5.2;
  for (const [r, op] of rings) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${op})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle bottom-left faint radar echo
  const blX = -2210 + 436.76 * 5.1;
  const blY = 520 + 71.0 * 5.1;
  ctx.lineWidth = 0.9 * 5.1;
  for (const [r, op] of [
    [35.36 * 5.1, 0.16],
    [49.5 * 5.1, 0.11],
    [63.65 * 5.1, 0.07],
  ] as Array<[number, number]>) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${op})`;
    ctx.beginPath();
    ctx.arc(blX, blY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Vertical divider between left editorial col (66..626) and right infographic stage (679..1534)
  drawVerticalDivider(ctx, 652, 58, 774);

  // Bottom-left brand logo + source line (auto-fit inside left column)
  await drawVatbrzLogo(ctx, 66, 738, 218);
  const footerText = formatFooterLine(meta, slide);
  let footerSize = 16;
  while (footerSize > 11.5) {
    ctx.font = `400 ${footerSize}px ${FONT_SANS}`;
    if (ctx.measureText(footerText).width <= 568) break;
    footerSize -= 0.5;
  }
  ctx.fillStyle = C.text64;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(footerText, 66, 836);

  drawBottomBar(ctx, DC_WIDTH, DC_HEIGHT, 20);
}

const IG_SAFE_TOP = 250;
const IG_SAFE_BOTTOM = 250;
const IG_SAFE_SIDE = 64;

function drawSafeZones(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(254, 223, 0, 0.55)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.fillRect(0, 0, IG_WIDTH, IG_SAFE_TOP);
  ctx.strokeRect(
    IG_SAFE_SIDE,
    IG_SAFE_TOP,
    IG_WIDTH - IG_SAFE_SIDE * 2,
    IG_HEIGHT - IG_SAFE_TOP - IG_SAFE_BOTTOM,
  );
  ctx.fillRect(0, IG_HEIGHT - IG_SAFE_BOTTOM, IG_WIDTH, IG_SAFE_BOTTOM);
  ctx.setLineDash([]);
  ctx.font = `600 19px ${FONT_SANS}`;
  ctx.fillStyle = 'rgba(254, 223, 0, 0.88)';
  ctx.textAlign = 'left';
  ctx.fillText('ZONA DE CABEÇALHO INSTAGRAM STORIES (250px)', 76, IG_SAFE_TOP - 16);
  ctx.fillText('ZONA INFERIOR / RODAPÉ INSTAGRAM STORIES (250px)', 76, IG_HEIGHT - IG_SAFE_BOTTOM + 28);
  ctx.restore();
}

// ============================================================================
// INSTAGRAM SLIDE RENDERERS (1080 x 1920)
// All primary content strictly inside safe zone: x = 76..1004, y = 250..1670
// (Footer source, VATBRZ logo, and gradient bar stay cleanly below y = 1700)
// ============================================================================
const IG_PAD = 76;
const IG_CW = IG_WIDTH - IG_PAD * 2; // 928px
const IG_KICKER_Y = 278;
const IG_TITLE1_Y = 350;
const IG_TITLE2_Y = 414;
const IG_SUB_Y = 466;

function renderCoverIG(ctx: CanvasRenderingContext2D, s: CoverSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const t1Size = fitTextSize(ctx, s.titleLine1, 74, IG_CW, 800);
  ctx.font = `800 ${t1Size}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, IG_PAD, 366);

  const yrSize = fitTextSize(ctx, s.heroYear, 162, IG_CW, 800);
  ctx.save();
  ctx.font = `800 ${yrSize}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.shadowColor = 'rgba(254, 223, 0, 0.24)';
  ctx.shadowBlur = 28;
  ctx.fillText(s.heroYear, IG_PAD, 514);
  ctx.restore();

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, 574, IG_CW, 28, 39, C.text88);

  const r1Y = subBot + 36;
  drawHorizontalRule(ctx, IG_PAD, r1Y, IG_CW);

  // Daily cadence editorial callout (clean left yellow bar, no box)
  const cY = r1Y + 42;
  const hasCadenceKicker = Boolean(s.cadenceKicker.trim());
  if (hasCadenceKicker) {
    drawTrackedMono(ctx, s.cadenceKicker, IG_PAD + 24, cY + 4, 18, C.yellow, 2.2);
  }
  const cTitleY = hasCadenceKicker ? cY + 46 : cY + 24;
  const cDetailY = hasCadenceKicker ? cY + 82 : cY + 62;
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.cadenceTitle, 34, IG_CW - 24, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.cadenceTitle, IG_PAD + 24, cTitleY);
  const cBot = drawSubtitle(ctx, s.cadenceDetail, IG_PAD + 24, cDetailY, IG_CW - 24, 24, 34, C.text74);
  const barTop = hasCadenceKicker ? cY - 14 : cTitleY - 28;
  ctx.fillStyle = C.yellow;
  ctx.fillRect(IG_PAD, barTop, 5, Math.max(76, cBot - barTop + 10));

  const r2Y = cBot + 38;
  drawHorizontalRule(ctx, IG_PAD, r2Y, IG_CW);

  // Chapter roadmap timeline
  const hasChaptersTitle = Boolean(s.chaptersTitle.trim());
  const chHeadY = r2Y + 42;
  if (hasChaptersTitle) {
    drawTrackedMono(ctx, s.chaptersTitle, IG_PAD, chHeadY, 18, C.text56, 2.0);
  }

  const hasCta = Boolean(s.ctaLine.trim());
  const chapters = s.chapters.slice(0, 5);
  const axisX = IG_PAD + 14;
  const textX = IG_PAD + 48;
  const chStartY = hasChaptersTitle ? chHeadY + 52 : r2Y + 62;
  const chEndY = hasCta ? 1476 : 1564;
  const chStep = chapters.length > 1 ? (chEndY - chStartY) / (chapters.length - 1) : 112;

  if (chapters.length > 1) {
    const axisGrad = ctx.createLinearGradient(axisX, chStartY, axisX, chEndY);
    axisGrad.addColorStop(0, C.yellow);
    axisGrad.addColorStop(0.5, C.cyan);
    axisGrad.addColorStop(1, C.green);
    ctx.fillStyle = axisGrad;
    ctx.fillRect(axisX - 1.5, chStartY, 3, chEndY - chStartY);
  }

  const nodeColors = [C.yellow, C.cyan, C.white, C.green, C.yellow];
  chapters.forEach((ch, idx) => {
    const y = chStartY + idx * chStep;
    const col = nodeColors[idx % nodeColors.length];
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(axisX, y, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawRunsLine(
      ctx,
      [
        { text: `${ch.number}  `, mono: true, weight: 700, color: col },
        { text: ch.title, weight: 800, color: C.white },
      ],
      textX,
      y + 7,
      27,
    );
    ctx.textAlign = 'left';
    ctx.font = `400 21px ${FONT_SANS}`;
    ctx.fillStyle = C.text74;
    ctx.fillText(ch.description, textX, y + 38);
  });

  if (hasCta) {
    drawHorizontalRule(ctx, IG_PAD, 1568, IG_CW);
    let ctaSize = 18;
    while (ctaSize > 13) {
      ctx.font = `700 ${ctaSize}px ${FONT_MONO}`;
      if (ctx.measureText(s.ctaLine.toUpperCase()).width + s.ctaLine.length * 1.8 <= IG_CW) break;
      ctaSize -= 1;
    }
    drawTrackedMono(ctx, s.ctaLine, IG_PAD, 1622, ctaSize, C.cyan, 1.8);
  }
}

function renderClosingIG(ctx: CanvasRenderingContext2D, s: ClosingSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine1, 64, IG_CW, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, IG_PAD, 354);

  ctx.font = `800 ${fitTextSize(ctx, s.titleAccent, 64, IG_CW, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, IG_PAD, 422);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, 480, IG_CW, 28, 39, C.text88);

  const r1Y = subBot + 52;
  drawHorizontalRule(ctx, IG_PAD, r1Y, IG_CW);

  // Pillar 1: Community
  const p1Y = r1Y + 58;
  drawTrackedMono(ctx, s.communityKicker, IG_PAD + 28, p1Y, 18, C.yellow, 2.2);
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.communityTitle, 38, IG_CW - 28, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.communityTitle, IG_PAD + 28, p1Y + 50);
  const p1Bot = drawSubtitle(ctx, s.communityBody, IG_PAD + 28, p1Y + 96, IG_CW - 28, 25, 36, C.text82);
  ctx.fillStyle = C.yellow;
  ctx.fillRect(IG_PAD, p1Y - 16, 5, Math.max(120, p1Bot - p1Y + 26));

  const r2Y = p1Bot + 54;
  drawHorizontalRule(ctx, IG_PAD, r2Y, IG_CW);

  // Pillar 2: Staff Team
  const p2Y = r2Y + 58;
  drawTrackedMono(ctx, s.staffKicker, IG_PAD + 28, p2Y, 18, C.green, 2.2);
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.staffTitle, 38, IG_CW - 28, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.staffTitle, IG_PAD + 28, p2Y + 50);
  const p2Bot = drawSubtitle(ctx, s.staffBody, IG_PAD + 28, p2Y + 96, IG_CW - 28, 25, 36, C.text82);

  const deptY = p2Bot + 48;
  let deptSize = 15.5;
  while (deptSize > 11) {
    ctx.font = `700 ${deptSize}px ${FONT_MONO}`;
    if (ctx.measureText(s.departmentsLine.toUpperCase()).width + s.departmentsLine.length * 1.4 <= IG_CW - 28) break;
    deptSize -= 0.5;
  }
  drawTrackedMono(ctx, s.departmentsLine, IG_PAD + 28, deptY, deptSize, C.green, 1.4);
  ctx.fillStyle = C.green;
  ctx.fillRect(IG_PAD, p2Y - 16, 5, Math.max(140, deptY - p2Y + 26));

  // Gratitude stats strip
  const r3Y = Math.min(1306, Math.max(deptY + 56, 1236));
  drawHorizontalRule(ctx, IG_PAD, r3Y, IG_CW);

  const sY = r3Y + 52;
  const stats = s.stats.slice(0, 3);
  const colW = IG_CW / Math.max(1, stats.length);
  stats.forEach((st, idx) => {
    const x = IG_PAD + idx * colW + (idx > 0 ? 18 : 0);
    if (idx > 0) {
      drawVerticalDivider(ctx, IG_PAD + idx * colW - 8, sY - 14, 114);
    }
    ctx.textAlign = 'left';
    ctx.font = `800 62px ${FONT_SANS}`;
    ctx.fillStyle = accentHex(st.color);
    ctx.fillText(st.value, x, sY + 56);
    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillStyle = C.text74;
    ctx.fillText(st.label, x, sY + 94);
  });

  // Final sign-off strictly inside safe zone (y <= 1650)
  const r4Y = 1484;
  drawHorizontalRule(ctx, IG_PAD, r4Y, IG_CW);

  drawTrackedMono(ctx, s.signoffKicker, IG_PAD, 1536, 18, C.cyan, 2.2);
  const fullSignoff = `${s.signoffBefore}${s.signoffAccent}`;
  const signSize = fitTextSize(ctx, fullSignoff, 46, IG_CW, 800);
  drawRunsLine(
    ctx,
    [
      { text: s.signoffBefore, color: C.white },
      { text: s.signoffAccent, color: C.yellow },
    ],
    IG_PAD,
    1604,
    signSize,
  );
}

function renderPanoramaIG(ctx: CanvasRenderingContext2D, s: PanoramaSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);

  const t1Size = fitTextSize(ctx, s.titleLine1, 90, IG_CW, 800);
  ctx.font = `800 ${t1Size}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.textAlign = 'left';
  ctx.fillText(s.titleLine1, IG_PAD, 376);

  const t2Size = fitTextSize(ctx, s.titleLine2, 90, IG_CW, 800);
  ctx.font = `800 ${t2Size}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleLine2, IG_PAD, 464);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, 518, IG_CW, 28, 39);

  const heroLabelY = subBot + 82;
  drawTrackedMono(ctx, s.heroLabel, IG_PAD, heroLabelY, 20, C.yellow, 2.4);

  const heroVal = formatIntBR(s.totalMovements);
  const heroSize = fitTextSize(ctx, heroVal, 152, IG_CW, 800);
  ctx.font = `800 ${heroSize}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(heroVal, IG_PAD, heroLabelY + 142);

  drawRunsLine(
    ctx,
    [
      { text: 'partidas e chegadas em ', weight: 400, color: C.text88 },
      { text: `${formatIntBR(s.totalAerodromes)} aeródromos`, weight: 700, color: C.cyan },
      { text: ' brasileiros', weight: 400, color: C.text88 },
    ],
    IG_PAD,
    heroLabelY + 198,
    30,
  );

  const ruleY = heroLabelY + 252;
  drawHorizontalRule(ctx, IG_PAD, ruleY, IG_CW);

  const col1X = IG_PAD;
  const col2X = IG_PAD + 488;
  const row1Y = ruleY + 86;
  const row2Y = row1Y + 246;

  // KPI 1: Voos
  drawTrackedMono(ctx, 'VOOS NO BRASIL', col1X, row1Y, 19, C.text56, 2.2);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.totalFlights), col1X, row1Y + 82);
  drawRunsLine(
    ctx,
    [
      { text: formatIntBR(s.domesticFlights), weight: 700, color: C.yellow },
      { text: ' dom. · ', weight: 400, color: C.text74 },
      { text: formatIntBR(s.internationalFlights), weight: 700, color: C.cyan },
      { text: ' internac.', weight: 400, color: C.text74 },
    ],
    col1X,
    row1Y + 124,
    24,
  );

  // KPI 2: Pilotos
  drawTrackedMono(ctx, 'PILOTOS DISTINTOS', col2X, row1Y, 19, C.text56, 2.2);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.totalPilots), col2X, row1Y + 82);
  ctx.font = `400 24px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('voaram no espaço aéreo BR', col2X, row1Y + 124);

  // KPI 3: Horas ATC
  drawTrackedMono(ctx, 'CONTROLE DE TRÁFEGO', col1X, row2Y, 19, C.text56, 2.2);
  const atcNum = formatIntBR(s.totalAtcHours);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.green;
  ctx.fillText(atcNum, col1X, row2Y + 82);
  const atcW = ctx.measureText(atcNum).width;
  ctx.font = `800 46px ${FONT_SANS}`;
  ctx.fillText('h', col1X + atcW + 2, row2Y + 82);
  drawRunsLine(
    ctx,
    [
      { text: 'em ', weight: 400, color: C.text74 },
      { text: `${formatIntBR(s.totalAtcSessions)} sessões`, weight: 700, color: C.white },
      { text: ' de serviço ATC', weight: 400, color: C.text74 },
    ],
    col1X,
    row2Y + 124,
    24,
  );

  // KPI 4: Controladores
  drawTrackedMono(ctx, 'CONTROLADORES ATIVOS', col2X, row2Y, 19, C.text56, 2.2);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatIntBR(s.totalControllers), col2X, row2Y + 82);
  drawRunsLine(
    ctx,
    [
      { text: 'em ', weight: 400, color: C.text74 },
      { text: `${formatIntBR(s.activePositions)} posições`, weight: 700, color: C.white },
      { text: ' ativas no país', weight: 400, color: C.text74 },
    ],
    col2X,
    row2Y + 124,
    24,
  );
}

function renderTopAirportsIG(ctx: CanvasRenderingContext2D, s: TopAirportsSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  drawRunsLine(
    ctx,
    [
      { text: s.titleLine1Before, color: C.white },
      { text: s.titleAccent, color: C.yellow },
    ],
    IG_PAD,
    IG_TITLE1_Y,
    60,
  );
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  const items = s.airports.slice(0, 12);
  const maxMov = Math.max(...items.map((a) => a.movements), 1);
  const startY = subBot + 56;
  const endY = 1528;
  const step = items.length > 1 ? (endY - startY) / (items.length - 1) : 76;

  items.forEach((a, idx) => {
    const cy = startY + idx * step;
    const isTop = idx === 0;
    const isTop3 = idx < 3;

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 ${isTop ? 32 : 28}px ${FONT_MONO}`;
    ctx.fillStyle = isTop ? C.yellow : C.white;
    ctx.fillText(a.icao, IG_PAD, cy);

    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillStyle = isTop ? 'rgba(255,255,255,0.96)' : C.text74;
    ctx.fillText(a.city, IG_PAD + 114, cy);
    const cityW = ctx.measureText(a.city).width;
    ctx.font = `400 17px ${FONT_MONO}`;
    ctx.fillStyle = C.text48;
    ctx.fillText(a.uf, IG_PAD + 114 + cityW + 8, cy + 1);

    const barX = IG_PAD + 344;
    const barW = 446;
    const barH = isTop ? 24 : 18;
    const barCol = isTop ? C.yellow : isTop3 ? C.cyan : C.barMuted;
    drawProgressBar(ctx, barX, cy - barH / 2, barW, barH, a.movements / maxMov, barCol);

    ctx.textAlign = 'right';
    ctx.font = `700 ${isTop ? 29 : 25}px ${FONT_MONO}`;
    ctx.fillStyle = isTop ? C.yellow : C.white;
    ctx.fillText(formatIntBR(a.movements), IG_PAD + IG_CW, cy);
  });

  ctx.textBaseline = 'alphabetic';
  drawHorizontalRule(ctx, IG_PAD, 1582, IG_CW);
  ctx.textAlign = 'left';
  ctx.font = `400 23px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`Top 5 concentraram ${formatPctBR(s.top5SharePct)} dos movimentos`, IG_PAD, 1632);

  ctx.textAlign = 'right';
  ctx.font = `700 25px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(`${formatIntBR(s.totalAerodromes)} AERÓDROMOS`, IG_PAD + IG_CW, 1632);
}

function renderFlightNetworkIG(ctx: CanvasRenderingContext2D, s: FlightNetworkSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  drawRunsLine(
    ctx,
    [
      { text: s.titleLine1Before, color: C.white },
      { text: s.titleAccent, color: C.yellow },
    ],
    IG_PAD,
    IG_TITLE1_Y,
    60,
  );
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  const total = Math.max(1, s.domesticFlights + s.internationalFlights);
  const domPct = (s.domesticFlights / total) * 100;
  const intlPct = 100 - domPct;

  const barY = subBot + 38;
  const barH = 48;
  const gap = 8;
  const domW = Math.max(180, Math.round(((IG_CW - gap) * domPct) / 100));
  const intlW = IG_CW - gap - domW;

  ctx.fillStyle = C.yellow;
  roundRect(ctx, IG_PAD, barY, domW, barH, 24);
  ctx.fill();
  ctx.fillStyle = C.cyan;
  roundRect(ctx, IG_PAD + domW + gap, barY, intlW, barH, 24);
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 25px ${FONT_SANS}`;
  ctx.fillStyle = C.navyTop;
  ctx.fillText(`${formatPctBR(domPct)} DOMÉSTICOS`, IG_PAD + 22, barY + barH / 2 + 1);

  ctx.textAlign = 'center';
  ctx.font = `800 24px ${FONT_SANS}`;
  ctx.fillText(formatPctBR(intlPct), IG_PAD + domW + gap + intlW / 2, barY + barH / 2 + 1);

  ctx.textBaseline = 'alphabetic';
  const statY = barY + 86;
  drawTrackedMono(ctx, 'VOOS DOMÉSTICOS', IG_PAD, statY, 18, C.yellow, 2.2);
  ctx.textAlign = 'left';
  ctx.font = `800 62px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.domesticFlights), IG_PAD, statY + 62);

  const c2 = IG_PAD + 488;
  drawTrackedMono(ctx, 'VOOS INTERNACIONAIS', c2, statY, 18, C.cyan, 2.2);
  ctx.font = `800 62px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.internationalFlights), c2, statY + 62);

  drawHorizontalRule(ctx, IG_PAD, statY + 96, IG_CW);

  // Top International Route Arc
  const arcTop = statY + 138;
  drawTrackedMono(ctx, 'ROTA INTERNACIONAL #1 DO ANO', IG_PAD, arcTop, 18, C.cyan, 2.2);

  ctx.textAlign = 'left';
  ctx.font = `700 58px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.topIntlRoute.origin, IG_PAD, arcTop + 68);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.topIntlRoute.originCity, IG_PAD, arcTop + 100);

  ctx.textAlign = 'right';
  ctx.font = `700 58px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.topIntlRoute.destination, IG_PAD + IG_CW, arcTop + 68);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.topIntlRoute.destinationCity, IG_PAD + IG_CW, arcTop + 100);

  drawFlightArc(ctx, IG_WIDTH / 2 - 140, arcTop + 22, 280, 52);
  ctx.textAlign = 'center';
  ctx.font = `700 27px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`${formatIntBR(s.topIntlRoute.flights)} VOOS`, IG_WIDTH / 2, arcTop + 106);

  const r2Y = arcTop + 136;
  drawHorizontalRule(ctx, IG_PAD, r2Y, IG_CW);

  // Top 8 Partners
  const pLabelY = r2Y + 42;
  drawTrackedMono(ctx, 'TOP 8 PARCEIROS INTERNACIONAIS (VOLUME RELATIVO)', IG_PAD, pLabelY, 18, C.text56, 2.0);

  const partners = s.partners.slice(0, 8);
  const maxW = Math.max(...partners.map((p) => p.weight), 1);
  const pStartY = pLabelY + 48;
  const pEndY = 1628;
  const pStep = partners.length > 1 ? (pEndY - pStartY) / (partners.length - 1) : 70;

  partners.forEach((p, idx) => {
    const cy = pStartY + idx * pStep;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 22px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.text56;
    ctx.fillText(p.code, IG_PAD, cy);

    ctx.font = `${idx === 0 ? 800 : 600} 25px ${FONT_SANS}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(p.name, IG_PAD + 74, cy);

    const barX = IG_PAD + 310;
    const barW = IG_CW - 310;
    const col = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.barMuted;
    drawProgressBar(ctx, barX, cy - 9, barW, 19, p.weight / maxW, col);
  });
  ctx.textBaseline = 'alphabetic';
}

function renderTopRoutesIG(ctx: CanvasRenderingContext2D, s: TopRoutesSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  drawRunsLine(
    ctx,
    [
      { text: s.titleLine1Before, color: C.white },
      { text: s.titleAccent, color: C.yellow },
    ],
    IG_PAD,
    IG_TITLE1_Y,
    60,
  );
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  // Dual-direction Ponte Aérea
  const bY = subBot + 42;
  ctx.textAlign = 'left';
  ctx.font = `700 68px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.bridge.from, IG_PAD, bY + 58);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.bridge.fromCity, IG_PAD, bY + 92);

  ctx.textAlign = 'right';
  ctx.font = `700 68px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.bridge.to, IG_PAD + IG_CW, bY + 58);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.bridge.toCity, IG_PAD + IG_CW, bY + 92);

  const midL = IG_PAD + 216;
  const midR = IG_PAD + IG_CW - 216;
  const midW = midR - midL;

  // Outbound line
  const g1 = ctx.createLinearGradient(midL, bY + 12, midR - 140, bY + 12);
  g1.addColorStop(0, 'rgba(254, 223, 0, 0.2)');
  g1.addColorStop(1, C.yellow);
  ctx.fillStyle = g1;
  ctx.fillRect(midL, bY + 10, midW - 142, 4);
  ctx.textAlign = 'right';
  ctx.font = `700 28px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`${formatIntBR(s.bridge.outboundFlights)} ▶`, midR, bY + 20);

  // Total pill
  const totalBridge = s.bridge.outboundFlights + s.bridge.inboundFlights;
  const pillText = `${formatIntBR(totalBridge)} VOOS TOTAIS`;
  ctx.font = `800 21px ${FONT_SANS}`;
  const pillW = Math.max(246, ctx.measureText(pillText).width + 42);
  const pillX = IG_WIDTH / 2 - pillW / 2;
  ctx.fillStyle = C.yellow;
  roundRect(ctx, pillX, bY + 32, pillW, 40, 20);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.navyTop;
  ctx.fillText(pillText, IG_WIDTH / 2, bY + 53);

  // Inbound line
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 28px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(`◀ ${formatIntBR(s.bridge.inboundFlights)}`, midL, bY + 102);
  const g2 = ctx.createLinearGradient(midL + 142, bY + 94, midR, bY + 94);
  g2.addColorStop(0, C.cyan);
  g2.addColorStop(1, 'rgba(53, 201, 247, 0.2)');
  ctx.fillStyle = g2;
  ctx.fillRect(midL + 142, bY + 92, midW - 142, 4);

  const r1Y = bY + 132;
  drawHorizontalRule(ctx, IG_PAD, r1Y, IG_CW);

  // Top 8 Domestic Routes
  drawTrackedMono(ctx, 'TOP 8 ROTAS DOMÉSTICAS', IG_PAD, r1Y + 42, 18, C.text56, 2.2);
  const routes = s.routes.slice(0, 8);
  const maxFl = Math.max(...routes.map((r) => r.flights), 1);
  const rtStartY = r1Y + 84;
  const rtEndY = 1446;
  const rtStep = routes.length > 1 ? (rtEndY - rtStartY) / (routes.length - 1) : 84;

  routes.forEach((rt, idx) => {
    const y = rtStartY + idx * rtStep;
    const col = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.white;
    const barCol = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.barMuted;

    drawRunsLine(
      ctx,
      [
        { text: `${rt.origin} → ${rt.destination}`, mono: true, weight: 700, color: col },
        { text: `   ${rt.label}`, weight: 400, color: C.text64 },
      ],
      IG_PAD,
      y,
      23,
    );

    ctx.textAlign = 'right';
    ctx.font = `700 25px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(formatIntBR(rt.flights), IG_PAD + IG_CW, y);

    drawProgressBar(ctx, IG_PAD, y + 11, IG_CW, 13, Math.max(0.14, rt.flights / maxFl), barCol);
  });

  // Regional Corridors
  drawHorizontalRule(ctx, IG_PAD, 1506, IG_CW);
  const cY = 1546;
  const corridors = s.corridors.slice(0, 3);
  const colW = IG_CW / 3;
  corridors.forEach((cor, idx) => {
    const x = IG_PAD + idx * colW;
    const col = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.text56;
    drawTrackedMono(ctx, `CORREDOR #${idx + 1}`, x, cY, 17, col, 2.0);
    ctx.textAlign = 'left';
    ctx.font = `400 21px ${FONT_SANS}`;
    ctx.fillStyle = C.text74;
    ctx.fillText(cor.label, x, cY + 30);
    ctx.font = `700 38px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(formatIntBR(cor.flights), x, cY + 76);
  });
}

function renderPilotsFleetIG(ctx: CanvasRenderingContext2D, s: PilotsFleetSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  drawRunsLine(
    ctx,
    [
      { text: s.titleLine1Before, color: C.white },
      { text: s.titleAccentLine1, color: C.yellow },
    ],
    IG_PAD,
    IG_TITLE1_Y,
    60,
  );
  drawRunsLine(
    ctx,
    [
      { text: s.titleAccentLine2, color: C.yellow },
      { text: s.titleLine2After, color: C.white },
    ],
    IG_PAD,
    IG_TITLE2_Y,
    60,
  );

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  // Donut + pilot regularity
  const donutCy = subBot + 158;
  drawDonut(ctx, IG_PAD + 132, donutCy, 98, 28, s.regularFlightsPct);

  const infoX = IG_PAD + 308;
  const infoW = IG_CW - 308;
  drawTrackedMono(ctx, 'PILOTOS REGULARES (6+ MESES)', infoX, donutCy - 80, 18, C.yellow, 2.0);
  const descText = `Apenas ${formatPctBR(s.regularPilotsPct, 0)} dos pilotos realizaram ${formatPctBR(s.regularFlightsPct, 0)} de todos os voos do ano.`;
  drawSubtitle(ctx, descText, infoX, donutCy - 38, infoW, 28, 37, C.white);

  ctx.textAlign = 'left';
  ctx.font = `700 42px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatPctBR(s.oneFlightPilotsPct, 0), infoX, donutCy + 78);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('voaram 1 vez no ano', infoX, donutCy + 108);

  ctx.font = `700 42px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.totalPilots), infoX + 250, donutCy + 78);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('pilotos distintos', infoX + 250, donutCy + 108);

  const r1Y = donutCy + 144;
  drawHorizontalRule(ctx, IG_PAD, r1Y, IG_CW);

  // Top 8 Aircraft
  drawTrackedMono(ctx, 'TOP 8 AERONAVES MAIS VOADAS NO BRASIL', IG_PAD, r1Y + 42, 18, C.text56, 2.0);
  const list = s.aircraft.slice(0, 8);
  const maxW = Math.max(...list.map((a) => a.weight), 1);
  const aStartY = r1Y + 88;
  const aEndY = 1448;
  const aStep = list.length > 1 ? (aEndY - aStartY) / (list.length - 1) : 72;

  list.forEach((ac, idx) => {
    const cy = aStartY + idx * aStep;
    const col = idx === 0 ? C.yellow : idx < 3 ? C.cyan : C.barMuted;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 21px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.text48;
    ctx.fillText(`#${idx + 1}`, IG_PAD, cy);

    ctx.font = `700 27px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(ac.icao, IG_PAD + 58, cy);

    ctx.font = `400 23px ${FONT_SANS}`;
    ctx.fillStyle = C.text88;
    ctx.fillText(ac.model, IG_PAD + 174, cy);

    drawProgressBar(ctx, IG_PAD + 462, cy - 9, IG_CW - 462, 19, ac.weight / maxW, col);
  });

  // Top 3 Airlines
  ctx.textBaseline = 'alphabetic';
  drawHorizontalRule(ctx, IG_PAD, 1500, IG_CW);
  drawTrackedMono(ctx, 'TOP 3 COMPANHIAS MAIS VOADAS (CALLSIGN ICAO)', IG_PAD, 1538, 17, C.text56, 2.0);
  const airlines = s.airlines.slice(0, 3);
  const colW = IG_CW / 3;
  airlines.forEach((al, idx) => {
    const x = IG_PAD + idx * colW;
    ctx.textAlign = 'left';
    ctx.font = `700 46px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : idx === 1 ? C.white : C.cyan;
    ctx.fillText(al.icao, x, 1594);
    ctx.font = `400 21px ${FONT_SANS}`;
    ctx.fillStyle = C.text82;
    ctx.fillText(al.name, x, 1626);
  });
}

function renderAtcRankingIG(ctx: CanvasRenderingContext2D, s: AtcRankingSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  drawRunsLine(
    ctx,
    [
      { text: s.titleAccent, color: C.yellow },
      { text: s.titleLine1After, color: C.white },
    ],
    IG_PAD,
    IG_TITLE1_Y,
    60,
  );
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  // Legend
  const legY = subBot + 38;
  let lx = IG_PAD;
  (['APP', 'CTR', 'TWR', 'GND'] as AtcPositionType[]).forEach((t) => {
    ctx.fillStyle = ATC_COLORS[t];
    ctx.beginPath();
    ctx.arc(lx + 7, legY - 7, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = C.text88;
    ctx.textAlign = 'left';
    ctx.fillText(t, lx + 24, legY);
    lx += 114;
  });

  // Top 8 Positions
  const items = s.positions.slice(0, 8);
  const maxH = Math.max(...items.map((p) => p.hours), 1);
  const pStartY = legY + 54;
  const pEndY = 1442;
  const pStep = items.length > 1 ? (pEndY - pStartY) / (items.length - 1) : 112;

  items.forEach((p, idx) => {
    const y = pStartY + idx * pStep;
    const col = ATC_COLORS[p.type];
    drawRunsLine(
      ctx,
      [
        { text: p.callsign, mono: true, weight: 700, color: col },
        { text: `   ${p.description}`, weight: 400, color: C.text74 },
      ],
      IG_PAD,
      y,
      27,
    );

    const sessStr = ` (${formatIntBR(p.sessions)})`;
    ctx.textAlign = 'right';
    ctx.font = `400 19px ${FONT_MONO}`;
    ctx.fillStyle = C.text56;
    ctx.fillText(sessStr, IG_PAD + IG_CW, y);
    const sessW = ctx.measureText(sessStr).width;

    ctx.font = `700 28px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(formatHoursBR(p.hours), IG_PAD + IG_CW - sessW, y);

    drawProgressBar(ctx, IG_PAD, y + 13, IG_CW, 18, p.hours / maxH, col);
  });

  // Layer leaders
  drawHorizontalRule(ctx, IG_PAD, 1506, IG_CW);
  const leaders = s.leaders.slice(0, 3);
  const colW = IG_CW / 3;
  leaders.forEach((ld, idx) => {
    const x = IG_PAD + idx * colW;
    drawTrackedMono(ctx, ld.roleLabel, x, 1546, 17, accentHex(ld.color), 2.0);
    ctx.textAlign = 'left';
    ctx.font = `700 42px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(ld.icao, x, 1594);
    ctx.font = `400 21px ${FONT_SANS}`;
    ctx.fillStyle = C.text74;
    ctx.fillText(`${formatHoursBR(ld.hours)} · ${ld.controllers} ATCs`, x, 1626);
  });
}

function renderAirspaceLayersIG(ctx: CanvasRenderingContext2D, s: AirspaceLayersSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.textAlign = 'left';
  ctx.fillText(s.titleLine1, IG_PAD, IG_TITLE1_Y);
  drawRunsLine(
    ctx,
    [
      { text: s.titleLine2Before, color: C.white },
      { text: s.titleAccent, color: C.yellow },
    ],
    IG_PAD,
    IG_TITLE2_Y,
    60,
  );

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  const axisX = IG_PAD + 12;
  const contentX = IG_PAD + 48;
  const contentW = IG_CW - 48;

  // Vertical glowing altitude line
  const lineTop = subBot + 54;
  const lineBot = 1618;
  const axisGrad = ctx.createLinearGradient(axisX, lineTop, axisX, lineBot);
  axisGrad.addColorStop(0, C.cyan);
  axisGrad.addColorStop(0.42, C.yellow);
  axisGrad.addColorStop(0.76, C.green);
  axisGrad.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
  ctx.fillStyle = axisGrad;
  ctx.fillRect(axisX - 1.5, lineTop, 3, lineBot - lineTop);

  const drawNode = (y: number, color: string, glow = true) => {
    ctx.save();
    if (glow) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(axisX, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Layer 1: CTR
  const y1 = lineTop + 8;
  drawNode(y1, C.cyan);
  drawTrackedMono(
    ctx,
    `FL245+ · CONTROLE DE ÁREA (CTR) · ${formatDecimalBR(s.ctr.perHour)} ATEND./HORA`,
    contentX,
    y1 + 6,
    17,
    C.cyan,
    1.8,
  );
  ctx.textAlign = 'left';
  ctx.font = `700 60px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.ctr.callsign, contentX, y1 + 76);
  ctx.font = `400 23px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${s.ctr.name} · ${s.ctr.sessions} sessões · ${s.ctr.controllers} controladores`, contentX, y1 + 112);

  ctx.textAlign = 'right';
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.ctr.handled), IG_PAD + IG_CW, y1 + 76);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`atendidos · ${formatHoursBR(s.ctr.hours)}`, IG_PAD + IG_CW, y1 + 110);

  drawHorizontalRule(ctx, contentX, y1 + 170, contentW);

  // Layer 2: APP
  const y2 = y1 + 240;
  drawNode(y2, C.yellow);
  drawTrackedMono(ctx, `TMA · APROXIMAÇÃO (APP) · ${s.app.badge}`, contentX, y2 + 6, 17, C.yellow, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 60px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.app.callsign, contentX, y2 + 76);
  ctx.font = `400 23px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${s.app.name} · ${s.app.sessions} sessões · ${s.app.controllers} controladores`, contentX, y2 + 112);

  ctx.textAlign = 'right';
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.app.handled), IG_PAD + IG_CW, y2 + 76);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`atendidos · ${formatHoursBR(s.app.hours)}`, IG_PAD + IG_CW, y2 + 110);

  drawHorizontalRule(ctx, contentX, y2 + 170, contentW);

  // Layer 3: Aerodrome
  const y3 = y2 + 240;
  const totalAdHours = s.aerodrome.twrHours + s.aerodrome.gndHours + s.aerodrome.delHours;
  drawNode(y3, C.green);
  drawTrackedMono(
    ctx,
    `AERÓDROMO · DEL + GND + TWR · ${formatDecimalBR(totalAdHours)} HORAS TOTAIS`,
    contentX,
    y3 + 6,
    17,
    C.green,
    1.8,
  );
  ctx.textAlign = 'left';
  ctx.font = `700 60px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.aerodrome.icao, contentX, y3 + 76);
  ctx.font = `400 23px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.aerodrome.name, contentX, y3 + 112);

  ctx.textAlign = 'right';
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.green;
  ctx.fillText(formatIntBR(s.aerodrome.handled), IG_PAD + IG_CW, y3 + 76);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('movimentos atendidos', IG_PAD + IG_CW, y3 + 110);

  // Stacked TWR / GND / DEL bar
  const sbY = y3 + 138;
  const denom = Math.max(0.1, totalAdHours);
  const gap = 6;
  const delW = Math.max(14, Math.round(((contentW - gap * 2) * s.aerodrome.delHours) / denom));
  const twrW = Math.max(24, Math.round(((contentW - gap * 2 - delW) * s.aerodrome.twrHours) / (s.aerodrome.twrHours + s.aerodrome.gndHours || 1)));
  const gndW = Math.max(24, contentW - gap * 2 - twrW - delW);

  ctx.fillStyle = C.green;
  roundRect(ctx, contentX, sbY, twrW, 19, 9.5);
  ctx.fill();
  ctx.fillStyle = C.cyan;
  roundRect(ctx, contentX + twrW + gap, sbY, gndW, 19, 9.5);
  ctx.fill();
  ctx.fillStyle = C.yellow;
  roundRect(ctx, contentX + twrW + gndW + gap * 2, sbY, delW, 19, 9.5);
  ctx.fill();

  const lblY = sbY + 46;
  drawRunsLine(ctx, [{ text: 'TWR ', mono: true, weight: 700, color: C.green }, { text: formatHoursBR(s.aerodrome.twrHours), mono: true, weight: 400, color: C.text88 }], contentX, lblY, 21);
  drawRunsLine(ctx, [{ text: 'GND ', mono: true, weight: 700, color: C.cyan }, { text: formatHoursBR(s.aerodrome.gndHours), mono: true, weight: 400, color: C.text88 }], contentX + contentW * 0.44, lblY, 21);
  const delLabel = `DEL ${formatHoursBR(s.aerodrome.delHours)}`;
  ctx.font = `700 21px ${FONT_MONO}`;
  const delLblW = ctx.measureText(delLabel).width;
  drawRunsLine(ctx, [{ text: 'DEL ', mono: true, weight: 700, color: C.yellow }, { text: formatHoursBR(s.aerodrome.delHours), mono: true, weight: 400, color: C.text88 }], contentX + contentW - delLblW, lblY, 21);

  drawHorizontalRule(ctx, contentX, y3 + 236, contentW);

  // Layer 4: Outside SE Tower
  const y4 = y3 + 302;
  drawNode(y4, C.white, false);
  drawTrackedMono(ctx, 'FORA DO SUDESTE · TORRE #1', contentX, y4 + 6, 17, C.yellow, 1.8);
  drawRunsLine(
    ctx,
    [
      { text: s.outsideSeTower.callsign, mono: true, weight: 700, color: C.yellow },
      { text: ` · ${s.outsideSeTower.city}`, weight: 800, color: C.white },
    ],
    contentX,
    y4 + 54,
    36,
  );
  ctx.textAlign = 'left';
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${s.outsideSeTower.sessions} sessões · ${s.outsideSeTower.controllers} controladores`, contentX, y4 + 90);

  ctx.textAlign = 'right';
  ctx.font = `700 54px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatHoursBR(s.outsideSeTower.hours), IG_PAD + IG_CW, y4 + 70);
}

function renderPrimeTimeIG(ctx: CanvasRenderingContext2D, s: PrimeTimeSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.textAlign = 'left';
  ctx.fillText(s.titleLine1, IG_PAD, IG_TITLE1_Y);
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  const topY = subBot + 50;
  drawTrackedMono(ctx, 'PICO DE COBERTURA ATC', IG_PAD, topY, 18, C.yellow, 2.0);
  ctx.font = `800 92px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatPctBR(s.peakCoveragePct, 0), IG_PAD, topY + 90);
  drawSubtitle(ctx, s.peakWindowText, IG_PAD, topY + 130, 420, 22, 30, C.text82);

  drawVerticalDivider(ctx, IG_WIDTH / 2, topY - 10, 174);

  const c2X = IG_WIDTH / 2 + 38;
  drawTrackedMono(ctx, 'COBERTURA MÉDIA NO ANO', c2X, topY, 18, C.cyan, 2.0);
  ctx.font = `800 92px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatPctBR(s.avgCoveragePct, 1), c2X, topY + 90);
  drawRunsLine(
    ctx,
    [
      { text: `${formatPctBR(s.centerPct)} `, weight: 700, color: C.cyan },
      { text: 'Centro · ', weight: 400, color: C.text82 },
      { text: `${formatPctBR(s.tmaPct)} `, weight: 700, color: C.yellow },
      { text: 'TMA · ', weight: 400, color: C.text82 },
      { text: `${formatPctBR(s.localPct)} `, weight: 700, color: C.green },
      { text: 'Local', weight: 400, color: C.text82 },
    ],
    c2X,
    topY + 130,
    21,
  );

  const ruleY = topY + 188;
  drawHorizontalRule(ctx, IG_PAD, ruleY, IG_CW);

  // Heatmap
  const hmLabelY = ruleY + 40;
  drawTrackedMono(ctx, 'HORAS DE ATC POR SEMANA · FAIXA NOBRE (UTC / BRASÍLIA)', IG_PAD, hmLabelY, 17, C.text56, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text64;
  ctx.fillText('Média semanal de horas online em cada hora do dia', IG_PAD, hmLabelY + 32);

  const cols = s.hoursUtc.slice(0, 8);
  const brt = s.hoursBrt.slice(0, 8);
  const dayColW = 78;
  const gap = 10;
  const cellW = Math.floor((IG_CW - dayColW - gap * (cols.length - 1)) / cols.length);
  const cellH = 74;
  const headY = hmLabelY + 76;

  cols.forEach((z, ci) => {
    const cx = IG_PAD + dayColW + ci * (cellW + gap) + cellW / 2;
    ctx.textAlign = 'center';
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(z, cx, headY);
    ctx.font = `400 16px ${FONT_MONO}`;
    ctx.fillStyle = C.text48;
    ctx.fillText(brt[ci] ?? '', cx, headY + 22);
  });

  const gridTop = headY + 40;
  const rowStep = cellH + 12;
  let maxVal = 0;

  s.days.slice(0, 7).forEach((row, ri) => {
    const ry = gridTop + ri * rowStep;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 22px ${FONT_MONO}`;
    ctx.fillStyle = row.highlight ? C.yellow : C.text82;
    ctx.fillText(row.day, IG_PAD, ry + cellH / 2);

    row.values.slice(0, cols.length).forEach((val, ci) => {
      if (val > maxVal) maxVal = val;
      const cx = IG_PAD + dayColW + ci * (cellW + gap);
      const st = heatColors(val);
      ctx.fillStyle = st.bg;
      roundRect(ctx, cx, ry, cellW, cellH, 15);
      ctx.fill();

      ctx.textAlign = 'center';
      ctx.font = `${st.weight} 22px ${FONT_MONO}`;
      ctx.fillStyle = st.fg;
      ctx.fillText(formatDecimalBR(val, 1), cx + cellW / 2, ry + cellH / 2 + 1);
    });
  });

  // Legend
  ctx.textBaseline = 'alphabetic';
  const legY = gridTop + 7 * rowStep + 26;
  ctx.textAlign = 'left';
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('Menor', IG_PAD, legY);
  const swatches = ['rgba(255,255,255,0.12)', 'rgba(53,201,247,0.34)', 'rgba(13,219,110,0.5)', C.green, C.yellow];
  swatches.forEach((col, i) => {
    ctx.fillStyle = col;
    roundRect(ctx, IG_PAD + 74 + i * 38, legY - 13, 28, 14, 7);
    ctx.fill();
  });
  ctx.font = `700 20px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`Pico (${formatHoursBR(maxVal)})`, IG_PAD + 74 + swatches.length * 38 + 8, legY);

  ctx.textAlign = 'right';
  ctx.font = `700 20px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText('BRT = UTC−3', IG_PAD + IG_CW, legY);
}

function renderTeamIG(ctx: CanvasRenderingContext2D, s: TeamSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.textAlign = 'left';
  ctx.fillText(s.titleLine1, IG_PAD, IG_TITLE1_Y);
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  // 45-dot matrix header
  const mTop = subBot + 48;
  const fromPilots = Math.min(s.newControllers, Math.max(0, s.fromPilotsCount));
  const directAtc = Math.max(0, s.newControllers - fromPilots);
  const fromPilotsPct = s.newControllers > 0 ? Math.round((fromPilots / s.newControllers) * 100) : 0;

  drawTrackedMono(ctx, 'DE PILOTO A CONTROLADOR NO ANO', IG_PAD, mTop, 18, C.yellow, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 44px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${formatIntBR(s.newControllers)} novos controladores`, IG_PAD, mTop + 52);

  ctx.textAlign = 'right';
  ctx.font = `700 72px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`${fromPilotsPct}%`, IG_PAD + IG_CW, mTop + 32);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text82;
  ctx.fillText('vieram da pilotagem', IG_PAD + IG_CW, mTop + 64);

  // Dot matrix (9 cols)
  const totalDots = Math.min(63, Math.max(1, s.newControllers));
  const cols = 9;
  const rows = Math.ceil(totalDots / cols);
  const dotR = rows <= 5 ? 23 : 18;
  const colStep = (IG_CW - dotR * 2) / (cols - 1);
  const rowStep = rows <= 5 ? 60 : 48;
  const dotStartY = mTop + 114;

  for (let i = 0; i < totalDots; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const dx = IG_PAD + dotR + c * colStep;
    const dy = dotStartY + r * rowStep;
    const isPilot = i < fromPilots;
    ctx.save();
    if (isPilot) {
      ctx.shadowColor = 'rgba(254, 223, 0, 0.35)';
      ctx.shadowBlur = 16;
      ctx.fillStyle = C.yellow;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(53, 201, 247, 0.24)';
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Matrix legend
  const legY = dotStartY + (rows - 1) * rowStep + dotR + 40;
  ctx.fillStyle = C.yellow;
  ctx.beginPath();
  ctx.arc(IG_PAD + 8, legY - 7, 8, 0, Math.PI * 2);
  ctx.fill();
  drawRunsLine(
    ctx,
    [
      { text: `${formatIntBR(fromPilots)} controladores `, weight: 700, color: C.yellow },
      { text: 'voaram antes de controlar', weight: 400, color: C.text88 },
    ],
    IG_PAD + 26,
    legY,
    22,
  );

  const rightLeg = `${formatIntBR(directAtc)} direto no ATC`;
  ctx.font = `400 22px ${FONT_SANS}`;
  const rlW = ctx.measureText(rightLeg).width;
  ctx.fillStyle = 'rgba(53, 201, 247, 0.3)';
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(IG_PAD + IG_CW - rlW - 22, legY - 7, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawRunsLine(
    ctx,
    [
      { text: `${formatIntBR(directAtc)} `, weight: 700, color: C.cyan },
      { text: 'direto no ATC', weight: 400, color: C.text88 },
    ],
    IG_PAD + IG_CW - rlW - 4,
    legY,
    22,
  );

  const ruleY = legY + 34;
  drawHorizontalRule(ctx, IG_PAD, ruleY, IG_CW);

  // Load distribution bars
  drawTrackedMono(
    ctx,
    `DISTRIBUIÇÃO DA CARGA ENTRE OS ${formatIntBR(s.totalControllers)} CONTROLADORES`,
    IG_PAD,
    ruleY + 42,
    17,
    C.text56,
    1.8,
  );

  const bars = s.concentration.slice(0, 3);
  const bStartY = ruleY + 98;
  const bStep = 104;
  bars.forEach((b, idx) => {
    const y = bStartY + idx * bStep;
    const col = accentHex(b.color);
    drawRunsLine(
      ctx,
      [
        { text: b.leadBold, weight: 700, color: C.white },
        { text: b.leadRest, weight: 400, color: C.text88 },
      ],
      IG_PAD,
      y,
      25,
    );
    ctx.textAlign = 'right';
    ctx.font = `700 25px ${FONT_MONO}`;
    ctx.fillStyle = col;
    ctx.fillText(`${formatPctBR(b.pct, 0)} das horas`, IG_PAD + IG_CW, y);
    drawProgressBar(ctx, IG_PAD, y + 15, IG_CW, 20, b.pct / 100, col);
  });

  // Green left-bar CTA (strictly inside y <= 1650)
  const ctaY = 1554;
  ctx.fillStyle = C.green;
  ctx.fillRect(IG_PAD, ctaY, 4, 66);
  drawSubtitle(ctx, s.ctaText, IG_PAD + 24, ctaY + 25, IG_CW - 24, 23, 32, C.text88);
}

function renderPeakRecordsIG(ctx: CanvasRenderingContext2D, s: PeakRecordsSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);
  ctx.font = `800 60px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.textAlign = 'left';
  ctx.fillText(s.titleLine1, IG_PAD, IG_TITLE1_Y);
  drawRunsLine(
    ctx,
    [
      { text: s.titleAccent, color: C.yellow },
      { text: s.titleLine2After, color: C.white },
    ],
    IG_PAD,
    IG_TITLE2_Y,
    60,
  );

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  // Normal vs Peak gauges
  const gY = subBot + 46;
  const colW = (IG_CW - 36) / 2;
  const maxMovDay = Math.max(s.normalMovPerDay, s.peakMovPerDay, 1);
  const maxAtcDay = Math.max(s.normalAtcPerDay, s.peakAtcPerDay, 1);

  drawTrackedMono(ctx, 'MOVIMENTOS / DIA', IG_PAD, gY, 17, C.text56, 2.0);
  drawGaugeRow(ctx, IG_PAD, gY + 32, colW, 'NORMAL', s.normalMovPerDay / maxMovDay, formatIntBR(s.normalMovPerDay), C.barMuted, C.text64, C.white);
  drawGaugeRow(ctx, IG_PAD, gY + 68, colW, 'PICO', s.peakMovPerDay / maxMovDay, formatIntBR(s.peakMovPerDay), C.yellow, C.yellow, C.yellow);

  const rColX = IG_PAD + colW + 36;
  drawTrackedMono(ctx, 'HORAS DE ATC / DIA', rColX, gY, 17, C.text56, 2.0);
  drawGaugeRow(ctx, rColX, gY + 32, colW, 'NORMAL', s.normalAtcPerDay / maxAtcDay, formatHoursBR(s.normalAtcPerDay), C.barMuted, C.text64, C.white);
  drawGaugeRow(ctx, rColX, gY + 68, colW, 'PICO', s.peakAtcPerDay / maxAtcDay, formatHoursBR(s.peakAtcPerDay), C.cyan, C.cyan, C.cyan);

  const r1Y = gY + 112;
  drawHorizontalRule(ctx, IG_PAD, r1Y, IG_CW);

  // Dual Records
  const recY = r1Y + 40;
  drawTrackedMono(ctx, 'DIA MAIS MOVIMENTADO', IG_PAD, recY, 17, C.yellow, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 86px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatIntBR(s.movRecord.value), IG_PAD, recY + 86);
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText('movimentos em 1 dia', IG_PAD, recY + 122);
  ctx.font = `400 19px ${FONT_MONO}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.movRecord.dateLabel, IG_PAD, recY + 154);
  ctx.fillText(s.movRecord.detail, IG_PAD, recY + 180);

  drawVerticalDivider(ctx, IG_WIDTH / 2, recY - 8, 196);

  const c2X = IG_WIDTH / 2 + 38;
  drawTrackedMono(ctx, 'RECORDE DE ATC EM 1 DIA', c2X, recY, 17, C.green, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 86px ${FONT_SANS}`;
  ctx.fillStyle = C.green;
  ctx.fillText(formatHoursBR(s.atcRecord.hours), c2X, recY + 86);
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText('de serviço no mesmo dia', c2X, recY + 122);
  ctx.font = `400 19px ${FONT_MONO}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.atcRecord.dateLabel, c2X, recY + 154);
  ctx.fillText(s.atcRecord.detail, c2X, recY + 180);

  const r2Y = recY + 214;
  drawHorizontalRule(ctx, IG_PAD, r2Y, IG_CW);

  // Top 8 Event Airports
  drawTrackedMono(ctx, `TOP 8 AEROPORTOS NOS ${s.peakDaysCount} DIAS DE PICO`, IG_PAD, r2Y + 40, 17, C.text56, 2.0);
  const evList = s.eventAirports.slice(0, 8);
  const maxEv = Math.max(...evList.map((e) => e.movements), 1);
  const eStartY = r2Y + 84;
  const eEndY = 1626;
  const eStep = evList.length > 1 ? (eEndY - eStartY) / (evList.length - 1) : 64;

  evList.forEach((a, idx) => {
    const cy = eStartY + idx * eStep;
    const col = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.barMuted;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 26px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(a.icao, IG_PAD, cy);

    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillStyle = C.text82;
    ctx.fillText(a.city, IG_PAD + 112, cy);

    drawProgressBar(ctx, IG_PAD + 338, cy - 8.5, 466, 17, a.movements / maxEv, col);

    ctx.textAlign = 'right';
    ctx.font = `700 25px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(formatIntBR(a.movements), IG_PAD + IG_CW, cy);
  });
  ctx.textBaseline = 'alphabetic';
}

function renderTrainingIG(ctx: CanvasRenderingContext2D, s: TrainingSlide): void {
  drawTrackedMono(ctx, s.kicker, IG_PAD, IG_KICKER_Y, 21, C.yellow, 2.8);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine1, 60, IG_CW, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, IG_PAD, IG_TITLE1_Y);

  ctx.font = `800 ${fitTextSize(ctx, s.titleAccent, 60, IG_CW, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, IG_PAD, IG_TITLE2_Y);

  const subBot = drawSubtitle(ctx, s.subtitle, IG_PAD, IG_SUB_Y, IG_CW, 27, 37);

  // Section 1: 3 Headline KPIs (Treinamentos, Exames, Promoções)
  const kpiTop = subBot + 46;
  const colW = IG_CW / 3;

  // Col 1: Treinamentos
  drawTrackedMono(ctx, 'TREINAMENTOS', IG_PAD, kpiTop, 17, C.cyan, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 84px ${FONT_SANS}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.trainingsTotal), IG_PAD, kpiTop + 82);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.studentsTrained)} alunos treinados`, IG_PAD, kpiTop + 118);

  drawVerticalDivider(ctx, IG_PAD + colW - 14, kpiTop - 8, 136);

  // Col 2: Exames
  const c2X = IG_PAD + colW + 14;
  drawTrackedMono(ctx, 'EXAMES PRÁTICOS', c2X, kpiTop, 17, C.green, 2.0);
  ctx.font = `800 84px ${FONT_SANS}`;
  ctx.fillStyle = C.green;
  ctx.fillText(formatIntBR(s.examsTotal), c2X, kpiTop + 82);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.examsApproved)} aprov. · ${formatIntBR(s.examsFailed)} reprov.`, c2X, kpiTop + 118);

  drawVerticalDivider(ctx, IG_PAD + colW * 2 - 6, kpiTop - 8, 136);

  // Col 3: Promoções
  const c3X = IG_PAD + colW * 2 + 22;
  drawTrackedMono(ctx, 'PROMOÇÕES', c3X, kpiTop, 17, C.yellow, 2.0);
  ctx.font = `800 84px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatIntBR(s.promotionsTotal), c3X, kpiTop + 82);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('S1 ao C1 no ano', c3X, kpiTop + 118);

  const r1Y = kpiTop + 150;
  drawHorizontalRule(ctx, IG_PAD, r1Y, IG_CW);

  // Section 2: Two side-by-side donuts (Aprovação & Sweatbox)
  const donutCy = r1Y + 116;
  const onlinePct = Math.max(0, 100 - s.sweatboxPct);

  drawDonut(ctx, IG_PAD + 70, donutCy, 58, 17, s.approvalRatePct, C.green, 'APROVADOS');
  const d1InfoX = IG_PAD + 154;
  drawTrackedMono(ctx, 'TAXA DE APROVAÇÃO', d1InfoX, donutCy - 40, 15, C.green, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 28px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${formatIntBR(s.examsApproved)} aprovados`, d1InfoX, donutCy - 2);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.examsFailed)} reprovados no ano`, d1InfoX, donutCy + 30);
  ctx.font = `700 17px ${FONT_MONO}`;
  ctx.fillStyle = C.green;
  ctx.fillText(
    `S2 ${s.examsByRating.S2} · S3 ${s.examsByRating.S3} · C1 ${s.examsByRating.C1}`,
    d1InfoX,
    donutCy + 60,
  );

  drawVerticalDivider(ctx, IG_WIDTH / 2, r1Y + 28, 176);

  const d2BaseX = IG_WIDTH / 2 + 26;
  drawDonut(ctx, d2BaseX + 70, donutCy, 58, 17, s.sweatboxPct, C.cyan, 'SWEATBOX');
  const d2InfoX = d2BaseX + 154;
  drawTrackedMono(ctx, 'AMBIENTE SIMULADO', d2InfoX, donutCy - 40, 15, C.cyan, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 28px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${formatPctBR(s.sweatboxPct, 0)} Sweatbox`, d2InfoX, donutCy - 2);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatPctBR(onlinePct, 0)} na rede online`, d2InfoX, donutCy + 30);
  ctx.font = `700 17px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(`${formatIntBR(s.trainingsTotal)} sessões práticas`, d2InfoX, donutCy + 60);

  const r2Y = r1Y + 232;
  drawHorizontalRule(ctx, IG_PAD, r2Y, IG_CW);

  // Section 3: Grouped Rating Distribution (S1, S2, S3, C1)
  const hdrY = r2Y + 40;
  drawTrackedMono(ctx, 'EVOLUÇÃO POR RATING', IG_PAD, hdrY, 17, C.text56, 2.0);

  const legendItems: Array<{ label: string; color: string }> = [
    { label: 'Treinamentos', color: C.cyan },
    { label: 'Exames', color: C.green },
    { label: 'Promoções', color: C.yellow },
  ];
  let legCursor = IG_PAD + IG_CW;
  ctx.font = `600 17px ${FONT_SANS}`;
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const it = legendItems[i];
    const tw = ctx.measureText(it.label).width;
    ctx.textAlign = 'right';
    ctx.fillStyle = C.text82;
    ctx.fillText(it.label, legCursor, hdrY);
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.arc(legCursor - tw - 14, hdrY - 6, 5.5, 0, Math.PI * 2);
    ctx.fill();
    legCursor -= tw + 44;
  }

  const ratings: Array<{
    code: string;
    scope: string;
    trainings: number;
    exams: number | null;
    promotions: number;
  }> = [
    { code: 'S1', scope: 'DEL / GND', trainings: s.trainingsByRating.S1, exams: null, promotions: s.promotionsByRating.S1 },
    { code: 'S2', scope: 'TWR', trainings: s.trainingsByRating.S2, exams: s.examsByRating.S2, promotions: s.promotionsByRating.S2 },
    { code: 'S3', scope: 'APP', trainings: s.trainingsByRating.S3, exams: s.examsByRating.S3, promotions: s.promotionsByRating.S3 },
    { code: 'C1', scope: 'CTR', trainings: s.trainingsByRating.C1, exams: s.examsByRating.C1, promotions: s.promotionsByRating.C1 },
  ];
  const maxRatingVal = Math.max(
    1,
    ...ratings.flatMap((r) => [r.trainings, r.exams ?? 0, r.promotions]),
  );

  const rowStartY = hdrY + 42;
  const rowStep = 104;
  const barX = IG_PAD + 148;
  const valColW = 104;
  const barW = IG_CW - 148 - valColW;

  ratings.forEach((r, idx) => {
    const y = rowStartY + idx * rowStep;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 40px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(r.code, IG_PAD, y + 32);
    ctx.font = `700 16px ${FONT_MONO}`;
    ctx.fillStyle = C.text56;
    ctx.fillText(r.scope, IG_PAD, y + 56);

    // Bar 1: Treinamentos (Cyan)
    drawProgressBar(ctx, barX, y, barW, 13, r.trainings / maxRatingVal, C.cyan);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `700 21px ${FONT_MONO}`;
    ctx.fillStyle = C.cyan;
    ctx.fillText(formatIntBR(r.trainings), IG_PAD + IG_CW, y + 6.5);

    // Bar 2: Exames (Green or teórico for S1)
    if (r.exams !== null) {
      drawProgressBar(ctx, barX, y + 23, barW, 13, r.exams / maxRatingVal, C.green);
      ctx.font = `700 21px ${FONT_MONO}`;
      ctx.fillStyle = C.green;
      ctx.fillText(formatIntBR(r.exams), IG_PAD + IG_CW, y + 29.5);
    } else {
      drawProgressBar(ctx, barX, y + 23, barW, 13, 0, C.green);
      ctx.font = `400 16px ${FONT_MONO}`;
      ctx.fillStyle = C.text48;
      ctx.fillText('teórico', IG_PAD + IG_CW, y + 29.5);
    }

    // Bar 3: Promoções (Yellow)
    drawProgressBar(ctx, barX, y + 46, barW, 13, r.promotions / maxRatingVal, C.yellow);
    ctx.font = `700 21px ${FONT_MONO}`;
    ctx.fillStyle = C.yellow;
    ctx.fillText(formatIntBR(r.promotions), IG_PAD + IG_CW, y + 52.5);
  });

  ctx.textBaseline = 'alphabetic';

  // Section 4: Equipe de Formação (Instrutores & Examinadores)
  const r3Y = 1496;
  drawHorizontalRule(ctx, IG_PAD, r3Y, IG_CW);

  const teamY = r3Y + 40;
  drawTrackedMono(ctx, 'INSTRUTORES ATIVOS', IG_PAD, teamY, 16, C.cyan, 2.0);
  const instrStr = formatIntBR(s.activeInstructors);
  ctx.textAlign = 'left';
  ctx.font = `700 62px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(instrStr, IG_PAD, teamY + 68);
  const instrW = ctx.measureText(instrStr).width;
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text82;
  ctx.fillText('instrutores conduziram', IG_PAD + instrW + 20, teamY + 40);
  ctx.fillStyle = C.cyan;
  ctx.font = `700 21px ${FONT_SANS}`;
  ctx.fillText(`${formatIntBR(s.trainingsTotal)} sessões de treino`, IG_PAD + instrW + 20, teamY + 68);

  drawVerticalDivider(ctx, IG_WIDTH / 2, r3Y + 24, 112);

  const exX = IG_WIDTH / 2 + 28;
  drawTrackedMono(ctx, 'EXAMINADORES ATIVOS', exX, teamY, 16, C.green, 2.0);
  const examStr = formatIntBR(s.activeExaminers);
  ctx.font = `700 62px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(examStr, exX, teamY + 68);
  const examW = ctx.measureText(examStr).width;
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text82;
  ctx.fillText('examinadores aplicaram', exX + examW + 20, teamY + 40);
  ctx.fillStyle = C.green;
  ctx.font = `700 21px ${FONT_SANS}`;
  ctx.fillText(`${formatIntBR(s.examsTotal)} exames práticos`, exX + examW + 20, teamY + 68);
}

function drawGaugeRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  lbl: string,
  ratio: number,
  valText: string,
  barColor: string,
  lblColor: string,
  valColor: string,
  compact = false,
): void {
  const lblW = compact ? 64 : 92;
  const valW = compact ? 62 : 76;
  const barH = compact ? 15 : 22;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 ${compact ? 15 : 19}px ${FONT_MONO}`;
  ctx.fillStyle = lblColor;
  ctx.fillText(lbl, x, y);

  drawProgressBar(ctx, x + lblW, y - barH / 2, w - lblW - valW - 14, barH, ratio, barColor);

  ctx.textAlign = 'right';
  ctx.font = `700 ${compact ? 19 : 25}px ${FONT_MONO}`;
  ctx.fillStyle = valColor;
  ctx.fillText(valText, x + w, y);
  ctx.textBaseline = 'alphabetic';
}

// ============================================================================
// DISCORD WIDESCREEN RENDERERS (1600 x 900)
// Left column: x = 66..626 (560px) | Divider: x = 652 | Right stage: x = 682..1534 (852px)
// ============================================================================
const DL_X = 66;
const DL_W = 556;
const DR_X = 696;
const DR_W = 838;

function renderCoverDC(ctx: CanvasRenderingContext2D, s: CoverSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine1, 56, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 144);

  ctx.save();
  ctx.font = `800 ${fitTextSize(ctx, s.heroYear, 128, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.shadowColor = 'rgba(254, 223, 0, 0.24)';
  ctx.shadowBlur = 24;
  ctx.fillText(s.heroYear, DL_X, 266);
  ctx.restore();

  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 316, DL_W, 21, 31, C.text88);

  const r1Y = subBot + 34;
  drawHorizontalRule(ctx, DL_X, r1Y, DL_W);

  // Daily cadence callout
  const cY = r1Y + 40;
  const hasCadenceKicker = Boolean(s.cadenceKicker.trim());
  if (hasCadenceKicker) {
    drawTrackedMono(ctx, s.cadenceKicker, DL_X + 20, cY + 4, 15, C.yellow, 2.0);
  }
  const cTitleY = hasCadenceKicker ? cY + 38 : cY + 20;
  const cDetailY = hasCadenceKicker ? cY + 68 : cY + 52;
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.cadenceTitle, 26, DL_W - 20, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.cadenceTitle, DL_X + 20, cTitleY);
  const cBot = drawSubtitle(ctx, s.cadenceDetail, DL_X + 20, cDetailY, DL_W - 20, 19, 27, C.text74);
  const barTop = hasCadenceKicker ? cY - 12 : cTitleY - 24;
  ctx.fillStyle = C.yellow;
  ctx.fillRect(DL_X, barTop, 4, Math.max(68, cBot - barTop + 8));

  // Right stage: 5-chapter roadmap timeline
  const hasChaptersTitle = Boolean(s.chaptersTitle.trim());
  if (hasChaptersTitle) {
    drawTrackedMono(ctx, s.chaptersTitle, DR_X, 74, 16, C.text56, 2.0);
  }

  const hasCta = Boolean(s.ctaLine.trim());
  const chapters = s.chapters.slice(0, 5);
  const axisX = DR_X + 14;
  const textX = DR_X + 46;
  const chStartY = hasChaptersTitle ? 148 : 122;
  const chEndY = hasCta ? 696 : 756;
  const chStep = chapters.length > 1 ? (chEndY - chStartY) / (chapters.length - 1) : 130;

  if (chapters.length > 1) {
    const axisGrad = ctx.createLinearGradient(axisX, chStartY, axisX, chEndY);
    axisGrad.addColorStop(0, C.yellow);
    axisGrad.addColorStop(0.5, C.cyan);
    axisGrad.addColorStop(1, C.green);
    ctx.fillStyle = axisGrad;
    ctx.fillRect(axisX - 1.5, chStartY, 3, chEndY - chStartY);
  }

  const nodeColors = [C.yellow, C.cyan, C.white, C.green, C.yellow];
  chapters.forEach((ch, idx) => {
    const y = chStartY + idx * chStep;
    const col = nodeColors[idx % nodeColors.length];
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 14;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(axisX, y, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawRunsLine(
      ctx,
      [
        { text: `${ch.number}  `, mono: true, weight: 700, color: col },
        { text: ch.title, weight: 800, color: C.white },
      ],
      textX,
      y + 7,
      27,
    );
    ctx.textAlign = 'left';
    ctx.font = `400 20px ${FONT_SANS}`;
    ctx.fillStyle = C.text74;
    ctx.fillText(ch.description, textX, y + 37);
  });

  if (hasCta) {
    drawHorizontalRule(ctx, DR_X, 780, DR_W);
    let ctaSize = 15;
    while (ctaSize > 11.5) {
      ctx.font = `700 ${ctaSize}px ${FONT_MONO}`;
      if (ctx.measureText(s.ctaLine.toUpperCase()).width + s.ctaLine.length * 1.6 <= DR_W) break;
      ctaSize -= 0.5;
    }
    drawTrackedMono(ctx, s.ctaLine, DR_X, 824, ctaSize, C.cyan, 1.6);
  }
}

function renderClosingDC(ctx: CanvasRenderingContext2D, s: ClosingSlide): void {
  // Left Editorial Column
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine1, 50, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 138);
  ctx.font = `800 ${fitTextSize(ctx, s.titleAccent, 50, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, DL_X, 194);

  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 240, DL_W, 20, 30, C.text88);

  const r1Y = subBot + 34;
  drawHorizontalRule(ctx, DL_X, r1Y, DL_W);

  // 3 Gratitude Stats
  const stY = r1Y + 42;
  const stats = s.stats.slice(0, 3);
  const colW = DL_W / Math.max(1, stats.length);
  stats.forEach((st, idx) => {
    const x = DL_X + idx * colW + (idx > 0 ? 12 : 0);
    if (idx > 0) {
      drawVerticalDivider(ctx, DL_X + idx * colW - 6, stY - 12, 88);
    }
    ctx.textAlign = 'left';
    ctx.font = `800 44px ${FONT_SANS}`;
    ctx.fillStyle = accentHex(st.color);
    ctx.fillText(st.value, x, stY + 40);
    ctx.font = `400 16px ${FONT_SANS}`;
    ctx.fillStyle = C.text74;
    ctx.fillText(st.label, x, stY + 68);
  });

  const r2Y = stY + 98;
  drawHorizontalRule(ctx, DL_X, r2Y, DL_W);

  // Sign-off
  const sgY = r2Y + 42;
  drawTrackedMono(ctx, s.signoffKicker, DL_X, sgY, 15, C.cyan, 2.0);
  const fullSignoff = `${s.signoffBefore}${s.signoffAccent}`;
  const signSize = fitTextSize(ctx, fullSignoff, 32, DL_W, 800);
  drawRunsLine(
    ctx,
    [
      { text: s.signoffBefore, color: C.white },
      { text: s.signoffAccent, color: C.yellow },
    ],
    DL_X,
    sgY + 46,
    signSize,
  );

  // Right Editorial Stage: Community + Staff appreciation pillars
  const p1Y = 152;
  drawTrackedMono(ctx, s.communityKicker, DR_X + 28, p1Y, 17, C.yellow, 2.2);
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.communityTitle, 40, DR_W - 28, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.communityTitle, DR_X + 28, p1Y + 54);
  const p1Bot = drawSubtitle(ctx, s.communityBody, DR_X + 28, p1Y + 104, DR_W - 28, 25, 37, C.text82);
  ctx.fillStyle = C.yellow;
  ctx.fillRect(DR_X, p1Y - 16, 5, Math.max(150, p1Bot - p1Y + 28));

  const midRuleY = Math.max(p1Bot + 62, 426);
  drawHorizontalRule(ctx, DR_X, midRuleY, DR_W);

  const p2Y = midRuleY + 62;
  drawTrackedMono(ctx, s.staffKicker, DR_X + 28, p2Y, 17, C.green, 2.2);
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.staffTitle, 40, DR_W - 28, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.staffTitle, DR_X + 28, p2Y + 54);
  const p2Bot = drawSubtitle(ctx, s.staffBody, DR_X + 28, p2Y + 104, DR_W - 28, 25, 37, C.text82);

  const deptY = Math.min(820, p2Bot + 52);
  let deptSize = 15;
  while (deptSize > 11) {
    ctx.font = `700 ${deptSize}px ${FONT_MONO}`;
    if (ctx.measureText(s.departmentsLine.toUpperCase()).width + s.departmentsLine.length * 1.3 <= DR_W - 28) break;
    deptSize -= 0.5;
  }
  drawTrackedMono(ctx, s.departmentsLine, DR_X + 28, deptY, deptSize, C.green, 1.3);
  ctx.fillStyle = C.green;
  ctx.fillRect(DR_X, p2Y - 16, 5, Math.max(180, deptY - p2Y + 28));
}

function renderPanoramaDC(ctx: CanvasRenderingContext2D, s: PanoramaSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine1, 66, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 148);
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine2, 66, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleLine2, DL_X, 214);

  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 260, DL_W, 22, 32);

  drawTrackedMono(ctx, s.heroLabel, DL_X, subBot + 56, 16, C.yellow, 2.0);
  const heroVal = formatIntBR(s.totalMovements);
  ctx.font = `800 ${fitTextSize(ctx, heroVal, 110, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(heroVal, DL_X, subBot + 162);

  drawRunsLine(
    ctx,
    [
      { text: 'partidas e chegadas em ', weight: 400, color: C.text88 },
      { text: `${formatIntBR(s.totalAerodromes)} aeródromos`, weight: 700, color: C.cyan },
    ],
    DL_X,
    subBot + 204,
    23,
  );

  // Right 2x2 KPIs
  const c1 = DR_X;
  const c2 = DR_X + 440;
  const r1 = 212;
  const r2 = 524;

  drawTrackedMono(ctx, 'VOOS NO BRASIL', c1, r1, 16, C.text56, 2.0);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.totalFlights), c1, r1 + 82);
  drawRunsLine(ctx, [{ text: formatIntBR(s.domesticFlights), weight: 700, color: C.yellow }, { text: ' domésticos', weight: 400, color: C.text74 }], c1, r1 + 124, 22);
  drawRunsLine(ctx, [{ text: formatIntBR(s.internationalFlights), weight: 700, color: C.cyan }, { text: ' internacionais', weight: 400, color: C.text74 }], c1, r1 + 156, 22);

  drawTrackedMono(ctx, 'PILOTOS DISTINTOS', c2, r1, 16, C.text56, 2.0);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.totalPilots), c2, r1 + 82);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('pilotos distintos voando', c2, r1 + 124);
  ctx.fillText('no espaço aéreo brasileiro', c2, r1 + 156);

  drawHorizontalRule(ctx, DR_X, r1 + 218, DR_W);

  drawTrackedMono(ctx, 'CONTROLE DE TRÁFEGO', c1, r2, 16, C.text56, 2.0);
  const atcNum = formatIntBR(s.totalAtcHours);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.green;
  ctx.fillText(atcNum, c1, r2 + 82);
  const wAtc = ctx.measureText(atcNum).width;
  ctx.font = `800 46px ${FONT_SANS}`;
  ctx.fillText('h', c1 + wAtc + 2, r2 + 82);
  drawRunsLine(ctx, [{ text: 'em ', weight: 400, color: C.text74 }, { text: `${formatIntBR(s.totalAtcSessions)} sessões`, weight: 700, color: C.white }], c1, r2 + 124, 22);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('de serviço ATC online', c1, r2 + 156);

  drawTrackedMono(ctx, 'CONTROLADORES ATIVOS', c2, r2, 16, C.text56, 2.0);
  ctx.font = `800 82px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatIntBR(s.totalControllers), c2, r2 + 82);
  drawRunsLine(ctx, [{ text: 'atuando em ', weight: 400, color: C.text74 }, { text: `${formatIntBR(s.activePositions)} posições`, weight: 700, color: C.white }], c2, r2 + 124, 22);
  ctx.font = `400 22px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('ativas pelo Brasil', c2, r2 + 156);
}

function renderTopAirportsDC(ctx: CanvasRenderingContext2D, s: TopAirportsSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  drawRunsLine(ctx, [{ text: s.titleLine1Before, color: C.white }, { text: s.titleAccent, color: C.yellow }], DL_X, 134, 48);
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, DL_X, 188);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 232, DL_W, 22, 32);

  drawHorizontalRule(ctx, DL_X, subBot + 42, DL_W);

  const leader = s.airports[0];
  const stY = subBot + 86;
  drawTrackedMono(ctx, 'LÍDER NACIONAL', DL_X, stY, 16, C.yellow, 2.0);
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(leader?.icao ?? '—', DL_X, stY + 56);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text82;
  ctx.fillText(`${formatIntBR(leader?.movements ?? 0)} movimentos`, DL_X, stY + 88);

  drawTrackedMono(ctx, 'REDE ATIVA', DL_X + 278, stY, 16, C.cyan, 2.0);
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.totalAerodromes), DL_X + 278, stY + 56);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text82;
  ctx.fillText('aeródromos no país', DL_X + 278, stY + 88);

  // Right: 12 airport bars
  const items = s.airports.slice(0, 12);
  const maxMov = Math.max(...items.map((a) => a.movements), 1);
  const startY = 82;
  const endY = 816;
  const step = items.length > 1 ? (endY - startY) / (items.length - 1) : 64;

  items.forEach((a, idx) => {
    const cy = startY + idx * step;
    const isTop = idx === 0, isTop3 = idx < 3;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 ${isTop ? 28 : 25}px ${FONT_MONO}`;
    ctx.fillStyle = isTop ? C.yellow : C.white;
    ctx.fillText(a.icao, DR_X, cy);

    ctx.font = `400 20px ${FONT_SANS}`;
    ctx.fillStyle = isTop ? 'rgba(255,255,255,0.96)' : C.text82;
    ctx.fillText(a.city, DR_X + 106, cy);
    const cityW = ctx.measureText(a.city).width;
    ctx.font = `400 15px ${FONT_MONO}`;
    ctx.fillStyle = C.text48;
    ctx.fillText(a.uf, DR_X + 106 + cityW + 7, cy + 1);

    const barX = DR_X + 324;
    const barW = 392;
    const barH = isTop ? 22 : 16;
    drawProgressBar(ctx, barX, cy - barH / 2, barW, barH, a.movements / maxMov, isTop ? C.yellow : isTop3 ? C.cyan : C.barMuted);

    ctx.textAlign = 'right';
    ctx.font = `700 ${isTop ? 26 : 22}px ${FONT_MONO}`;
    ctx.fillStyle = isTop ? C.yellow : C.white;
    ctx.fillText(formatIntBR(a.movements), DR_X + DR_W, cy);
  });
  ctx.textBaseline = 'alphabetic';
}

function renderFlightNetworkDC(ctx: CanvasRenderingContext2D, s: FlightNetworkSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  drawRunsLine(ctx, [{ text: s.titleLine1Before, color: C.white }, { text: s.titleAccent, color: C.yellow }], DL_X, 134, 48);
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, DL_X, 188);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 230, DL_W, 21, 30);

  const total = Math.max(1, s.domesticFlights + s.internationalFlights);
  const domPct = (s.domesticFlights / total) * 100;
  const intlPct = 100 - domPct;

  const barY = subBot + 34;
  const barH = 40;
  const domW = Math.max(160, Math.round(((DL_W - 6) * domPct) / 100));
  const intlW = DL_W - 6 - domW;
  ctx.fillStyle = C.yellow;
  roundRect(ctx, DL_X, barY, domW, barH, 20);
  ctx.fill();
  ctx.fillStyle = C.cyan;
  roundRect(ctx, DL_X + domW + 6, barY, intlW, barH, 20);
  ctx.fill();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `800 20px ${FONT_SANS}`;
  ctx.fillStyle = C.navyTop;
  ctx.fillText(`${formatPctBR(domPct)} DOMÉSTICOS`, DL_X + 18, barY + barH / 2 + 1);
  ctx.textAlign = 'center';
  ctx.fillText(formatPctBR(intlPct), DL_X + domW + 6 + intlW / 2, barY + barH / 2 + 1);

  ctx.textBaseline = 'alphabetic';
  const sY = barY + 74;
  drawTrackedMono(ctx, 'DOMÉSTICOS', DL_X, sY, 15, C.yellow, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.domesticFlights), DL_X, sY + 50);

  drawTrackedMono(ctx, 'INTERNACIONAIS', DL_X + 276, sY, 15, C.cyan, 2.0);
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillText(formatIntBR(s.internationalFlights), DL_X + 276, sY + 50);

  drawHorizontalRule(ctx, DL_X, sY + 78, DL_W);

  const aY = sY + 114;
  drawTrackedMono(ctx, 'ROTA INTERNACIONAL #1 DO ANO', DL_X, aY, 15, C.cyan, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `700 44px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.topIntlRoute.origin, DL_X, aY + 54);
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.topIntlRoute.originCity, DL_X, aY + 82);

  ctx.textAlign = 'right';
  ctx.font = `700 44px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.topIntlRoute.destination, DL_X + DL_W, aY + 54);
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.topIntlRoute.destinationCity, DL_X + DL_W, aY + 82);

  drawFlightArc(ctx, DL_X + DL_W / 2 - 96, aY + 18, 192, 42);
  ctx.textAlign = 'center';
  ctx.font = `700 21px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`${formatIntBR(s.topIntlRoute.flights)} VOOS`, DL_X + DL_W / 2, aY + 84);

  // Right: Top 8 International Partners
  drawTrackedMono(ctx, 'TOP 8 PARCEIROS INTERNACIONAIS (VOLUME RELATIVO)', DR_X, 74, 16, C.text56, 2.0);
  const partners = s.partners.slice(0, 8);
  const maxW = Math.max(...partners.map((p) => p.weight), 1);
  const pStartY = 128;
  const pEndY = 804;
  const pStep = partners.length > 1 ? (pEndY - pStartY) / (partners.length - 1) : 92;

  partners.forEach((p, idx) => {
    const cy = pStartY + idx * pStep;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 22px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.text56;
    ctx.fillText(p.code, DR_X, cy);

    ctx.font = `${idx === 0 ? 800 : 600} 26px ${FONT_SANS}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(p.name, DR_X + 74, cy);

    drawProgressBar(ctx, DR_X + 314, cy - 11, DR_W - 314, 22, p.weight / maxW, idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.barMuted);
  });
  ctx.textBaseline = 'alphabetic';
}

function renderTopRoutesDC(ctx: CanvasRenderingContext2D, s: TopRoutesSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  drawRunsLine(ctx, [{ text: s.titleLine1Before, color: C.white }, { text: s.titleAccent, color: C.yellow }], DL_X, 134, 48);
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, DL_X, 188);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 230, DL_W, 21, 30);

  // Ponte Aérea compact
  const bY = subBot + 40;
  ctx.textAlign = 'left';
  ctx.font = `700 50px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.bridge.from, DL_X, bY + 46);
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.bridge.fromCity.split('·')[0].trim(), DL_X, bY + 76);

  ctx.textAlign = 'right';
  ctx.font = `700 50px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.bridge.to, DL_X + DL_W, bY + 46);
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.bridge.toCity.split('·')[0].trim(), DL_X + DL_W, bY + 76);

  const midL = DL_X + 148;
  const midR = DL_X + DL_W - 148;
  ctx.fillStyle = C.yellow;
  ctx.fillRect(midL, bY + 8, midR - midL - 102, 3);
  ctx.textAlign = 'right';
  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillText(`${formatIntBR(s.bridge.outboundFlights)} ▶`, midR, bY + 16);

  const totalBridge = s.bridge.outboundFlights + s.bridge.inboundFlights;
  const pillText = `${formatIntBR(totalBridge)} TOTAIS`;
  ctx.font = `800 17px ${FONT_SANS}`;
  const pillW = Math.max(150, ctx.measureText(pillText).width + 32);
  ctx.fillStyle = C.yellow;
  roundRect(ctx, DL_X + DL_W / 2 - pillW / 2, bY + 28, pillW, 32, 16);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.navyTop;
  ctx.fillText(pillText, DL_X + DL_W / 2, bY + 45);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(`◀ ${formatIntBR(s.bridge.inboundFlights)}`, midL, bY + 84);
  ctx.fillStyle = C.cyan;
  ctx.fillRect(midL + 102, bY + 76, midR - midL - 102, 3);

  drawHorizontalRule(ctx, DL_X, bY + 114, DL_W);

  const cY = bY + 148;
  drawTrackedMono(ctx, 'MAIORES CORREDORES REGIONAIS', DL_X, cY, 15, C.text56, 2.0);
  const colW = DL_W / 3;
  s.corridors.slice(0, 3).forEach((cor, idx) => {
    const x = DL_X + idx * colW;
    ctx.textAlign = 'left';
    ctx.font = `700 17px ${FONT_SANS}`;
    ctx.fillStyle = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.text74;
    ctx.fillText(cor.shortLabel, x, cY + 30);
    ctx.font = `700 30px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(formatIntBR(cor.flights), x, cY + 66);
  });

  // Right: Top 8 Domestic Routes
  drawTrackedMono(ctx, 'TOP 8 ROTAS DOMÉSTICAS', DR_X, 74, 16, C.text56, 2.0);
  const routes = s.routes.slice(0, 8);
  const maxFl = Math.max(...routes.map((r) => r.flights), 1);
  const rtStartY = 122;
  const rtEndY = 790;
  const rtStep = routes.length > 1 ? (rtEndY - rtStartY) / (routes.length - 1) : 90;

  routes.forEach((rt, idx) => {
    const y = rtStartY + idx * rtStep;
    const col = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.white;
    drawRunsLine(
      ctx,
      [
        { text: `${rt.origin} → ${rt.destination}`, mono: true, weight: 700, color: col },
        { text: `   ${rt.label}`, weight: 400, color: C.text64 },
      ],
      DR_X,
      y,
      23,
    );
    ctx.textAlign = 'right';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(formatIntBR(rt.flights), DR_X + DR_W, y);
    drawProgressBar(ctx, DR_X, y + 12, DR_W, 15, Math.max(0.14, rt.flights / maxFl), idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.barMuted);
  });
}

function renderPilotsFleetDC(ctx: CanvasRenderingContext2D, s: PilotsFleetSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  drawRunsLine(ctx, [{ text: s.titleLine1Before, color: C.white }, { text: s.titleAccentLine1, color: C.yellow }], DL_X, 134, 48);
  drawRunsLine(ctx, [{ text: s.titleAccentLine2, color: C.yellow }, { text: s.titleLine2After, color: C.white }], DL_X, 188, 48);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 230, DL_W, 21, 30);

  const dCy = subBot + 148;
  drawDonut(ctx, DL_X + 106, dCy, 84, 24, s.regularFlightsPct);

  const ix = DL_X + 236;
  const iw = DL_W - 236;
  drawSubtitle(
    ctx,
    `Apenas ${formatPctBR(s.regularPilotsPct, 0)} dos pilotos (ativos 6+ meses) fizeram ${formatPctBR(s.regularFlightsPct, 0)} dos voos.`,
    ix,
    dCy - 52,
    iw,
    22,
    30,
    C.white,
  );
  ctx.textAlign = 'left';
  ctx.font = `700 34px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatPctBR(s.oneFlightPilotsPct, 0), ix, dCy + 54);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('1 voo no ano', ix, dCy + 80);

  ctx.font = `700 34px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.totalPilots), ix + 150, dCy + 54);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('pilotos', ix + 150, dCy + 80);

  // Right: Top 8 Aircraft + Top 3 Airlines
  drawTrackedMono(ctx, 'TOP 8 AERONAVES MAIS VOADAS NO BRASIL', DR_X, 74, 16, C.text56, 2.0);
  const list = s.aircraft.slice(0, 8);
  const maxW = Math.max(...list.map((a) => a.weight), 1);
  const aStartY = 122;
  const aEndY = 620;
  const aStep = list.length > 1 ? (aEndY - aStartY) / (list.length - 1) : 68;

  list.forEach((ac, idx) => {
    const cy = aStartY + idx * aStep;
    const col = idx === 0 ? C.yellow : idx < 3 ? C.cyan : C.barMuted;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.text48;
    ctx.fillText(`#${idx + 1}`, DR_X, cy);
    ctx.font = `700 25px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(ac.icao, DR_X + 50, cy);
    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillStyle = C.text88;
    ctx.fillText(ac.model, DR_X + 156, cy);
    drawProgressBar(ctx, DR_X + 414, cy - 9, DR_W - 414, 18, ac.weight / maxW, col);
  });

  ctx.textBaseline = 'alphabetic';
  drawHorizontalRule(ctx, DR_X, 668, DR_W);
  drawTrackedMono(ctx, 'TOP 3 COMPANHIAS MAIS VOADAS (CALLSIGN ICAO)', DR_X, 704, 16, C.text56, 2.0);
  const colW = DR_W / 3;
  s.airlines.slice(0, 3).forEach((al, idx) => {
    const x = DR_X + idx * colW;
    ctx.textAlign = 'left';
    ctx.font = `700 44px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : idx === 1 ? C.white : C.cyan;
    ctx.fillText(al.icao, x, 762);
    ctx.font = `400 19px ${FONT_SANS}`;
    ctx.fillStyle = C.text82;
    ctx.fillText(al.name, x, 792);
  });
}

function renderAtcRankingDC(ctx: CanvasRenderingContext2D, s: AtcRankingSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  drawRunsLine(ctx, [{ text: s.titleAccent, color: C.yellow }, { text: s.titleLine1After, color: C.white }], DL_X, 134, 48);
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine2, DL_X, 188);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 230, DL_W, 21, 30);

  const legY = subBot + 42;
  let lx = DL_X;
  (['APP', 'CTR', 'TWR', 'GND'] as AtcPositionType[]).forEach((t) => {
    ctx.fillStyle = ATC_COLORS[t];
    ctx.beginPath();
    ctx.arc(lx + 6, legY - 6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillStyle = C.text88;
    ctx.textAlign = 'left';
    ctx.fillText(t, lx + 20, legY);
    lx += 94;
  });

  drawHorizontalRule(ctx, DL_X, legY + 28, DL_W);
  drawTrackedMono(ctx, 'LÍDERES POR CAMADA', DL_X, legY + 64, 16, C.text56, 2.0);
  s.leaders.slice(0, 3).forEach((ld, idx) => {
    const y = legY + 108 + idx * 54;
    drawRunsLine(
      ctx,
      [
        { text: ld.callsign, mono: true, weight: 700, color: accentHex(ld.color) },
        { text: `   ${ld.shortRole}`, weight: 400, color: C.text74 },
      ],
      DL_X,
      y,
      24,
    );
    ctx.textAlign = 'right';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(formatHoursBR(ld.hours), DL_X + DL_W, y);
  });

  // Right: Top 8 ATC Positions
  drawTrackedMono(ctx, 'TOP 8 POSIÇÕES ATC POR HORAS ONLINE', DR_X, 74, 16, C.text56, 2.0);
  const items = s.positions.slice(0, 8);
  const maxH = Math.max(...items.map((p) => p.hours), 1);
  const pStartY = 122;
  const pEndY = 792;
  const pStep = items.length > 1 ? (pEndY - pStartY) / (items.length - 1) : 90;

  items.forEach((p, idx) => {
    const y = pStartY + idx * pStep;
    const col = ATC_COLORS[p.type];
    drawRunsLine(
      ctx,
      [
        { text: p.callsign, mono: true, weight: 700, color: col },
        { text: `   ${p.description}`, weight: 400, color: C.text74 },
      ],
      DR_X,
      y,
      24,
    );
    const sessStr = ` (${formatIntBR(p.sessions)})`;
    ctx.textAlign = 'right';
    ctx.font = `400 18px ${FONT_MONO}`;
    ctx.fillStyle = C.text56;
    ctx.fillText(sessStr, DR_X + DR_W, y);
    const sw = ctx.measureText(sessStr).width;
    ctx.font = `700 25px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(formatHoursBR(p.hours), DR_X + DR_W - sw, y);
    drawProgressBar(ctx, DR_X, y + 12, DR_W, 17, p.hours / maxH, col);
  });
}

function renderAirspaceLayersDC(ctx: CanvasRenderingContext2D, s: AirspaceLayersSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 134);
  drawRunsLine(ctx, [{ text: s.titleLine2Before, color: C.white }, { text: s.titleAccent, color: C.yellow }], DL_X, 188, 48);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 232, DL_W, 21, 31);

  drawHorizontalRule(ctx, DL_X, subBot + 42, DL_W);
  const tY = subBot + 84;
  drawTrackedMono(ctx, 'FORA DO SUDESTE · TORRE #1', DL_X, tY, 16, C.yellow, 2.0);
  ctx.font = `700 50px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.outsideSeTower.callsign, DL_X, tY + 56);
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`Torre ${s.outsideSeTower.city} · ${formatHoursBR(s.outsideSeTower.hours)}`, DL_X, tY + 94);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${s.outsideSeTower.sessions} sessões conduzidas por ${s.outsideSeTower.controllers} controladores`, DL_X, tY + 126);

  // Right: Vertical Altitude Axis
  const axisX = DR_X + 10;
  const cx = DR_X + 44;
  const cw = DR_W - 44;
  const axisGrad = ctx.createLinearGradient(axisX, 80, axisX, 800);
  axisGrad.addColorStop(0, C.cyan);
  axisGrad.addColorStop(0.5, C.yellow);
  axisGrad.addColorStop(1, C.green);
  ctx.fillStyle = axisGrad;
  ctx.fillRect(axisX - 1.5, 80, 3, 720);

  const node = (y: number, col: string) => {
    ctx.save();
    ctx.shadowColor = col;
    ctx.shadowBlur = 16;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(axisX, y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // CTR
  const y1 = 84;
  node(y1, C.cyan);
  drawTrackedMono(ctx, `FL245+ · CONTROLE DE ÁREA (CTR) · ${formatDecimalBR(s.ctr.perHour)} ATEND./HORA`, cx, y1 + 4, 16, C.cyan, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 56px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.ctr.callsign, cx, y1 + 72);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${s.ctr.name} · ${s.ctr.sessions} sessões · ${s.ctr.controllers} controladores`, cx, y1 + 106);
  ctx.textAlign = 'right';
  ctx.font = `700 48px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.ctr.handled), DR_X + DR_W, y1 + 72);
  ctx.font = `400 19px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`atendidos · ${formatHoursBR(s.ctr.hours)}`, DR_X + DR_W, y1 + 104);

  drawHorizontalRule(ctx, cx, y1 + 178, cw);

  // APP
  const y2 = 342;
  node(y2, C.yellow);
  drawTrackedMono(ctx, `TMA · APROXIMAÇÃO (APP) · ${s.app.badge}`, cx, y2 + 4, 16, C.yellow, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 56px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.app.callsign, cx, y2 + 72);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${s.app.name} · ${s.app.sessions} sessões · ${s.app.controllers} controladores`, cx, y2 + 106);
  ctx.textAlign = 'right';
  ctx.font = `700 48px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.app.handled), DR_X + DR_W, y2 + 72);
  ctx.font = `400 19px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`atendidos · ${formatHoursBR(s.app.hours)}`, DR_X + DR_W, y2 + 104);

  drawHorizontalRule(ctx, cx, y2 + 178, cw);

  // Aerodrome
  const y3 = 602;
  const totalAd = s.aerodrome.twrHours + s.aerodrome.gndHours + s.aerodrome.delHours;
  node(y3, C.green);
  drawTrackedMono(ctx, `AERÓDROMO · DEL + GND + TWR · ${formatDecimalBR(totalAd)} HORAS TOTAIS`, cx, y3 + 4, 16, C.green, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 56px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.aerodrome.icao, cx, y3 + 72);
  ctx.font = `400 21px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.aerodrome.name, cx, y3 + 106);
  ctx.textAlign = 'right';
  ctx.font = `700 48px ${FONT_MONO}`;
  ctx.fillStyle = C.green;
  ctx.fillText(formatIntBR(s.aerodrome.handled), DR_X + DR_W, y3 + 72);
  ctx.font = `400 19px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('movimentos atendidos', DR_X + DR_W, y3 + 104);

  const sbY = y3 + 132;
  const denom = Math.max(0.1, totalAd);
  const gap = 5;
  const delW = Math.max(12, Math.round(((cw - gap * 2) * s.aerodrome.delHours) / denom));
  const twrW = Math.max(24, Math.round(((cw - gap * 2 - delW) * s.aerodrome.twrHours) / (s.aerodrome.twrHours + s.aerodrome.gndHours || 1)));
  const gndW = Math.max(24, cw - gap * 2 - twrW - delW);

  ctx.fillStyle = C.green;
  roundRect(ctx, cx, sbY, twrW, 18, 9);
  ctx.fill();
  ctx.fillStyle = C.cyan;
  roundRect(ctx, cx + twrW + gap, sbY, gndW, 18, 9);
  ctx.fill();
  ctx.fillStyle = C.yellow;
  roundRect(ctx, cx + twrW + gndW + gap * 2, sbY, delW, 18, 9);
  ctx.fill();

  const ly = sbY + 42;
  drawRunsLine(ctx, [{ text: 'TWR ', mono: true, weight: 700, color: C.green }, { text: formatHoursBR(s.aerodrome.twrHours), mono: true, weight: 400, color: C.text88 }], cx, ly, 20);
  drawRunsLine(ctx, [{ text: 'GND ', mono: true, weight: 700, color: C.cyan }, { text: formatHoursBR(s.aerodrome.gndHours), mono: true, weight: 400, color: C.text88 }], cx + cw * 0.44, ly, 20);
  const delText = `DEL ${formatHoursBR(s.aerodrome.delHours)}`;
  ctx.font = `700 20px ${FONT_MONO}`;
  const dw = ctx.measureText(delText).width;
  drawRunsLine(ctx, [{ text: 'DEL ', mono: true, weight: 700, color: C.yellow }, { text: formatHoursBR(s.aerodrome.delHours), mono: true, weight: 400, color: C.text88 }], cx + cw - dw, ly, 20);
}

function renderPrimeTimeDC(ctx: CanvasRenderingContext2D, s: PrimeTimeSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 134);
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, DL_X, 188);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 230, DL_W, 21, 30);

  const pY = subBot + 48;
  drawTrackedMono(ctx, 'PICO DE COBERTURA ATC', DL_X, pY, 15, C.yellow, 2.0);
  ctx.font = `800 84px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatPctBR(s.peakCoveragePct, 0), DL_X, pY + 82);
  drawSubtitle(ctx, s.peakWindowText, DL_X, pY + 116, DL_W, 20, 28, C.text82);

  drawHorizontalRule(ctx, DL_X, pY + 150, DL_W);

  const aY = pY + 186;
  drawTrackedMono(ctx, 'COBERTURA MÉDIA NO ANO', DL_X, aY, 15, C.cyan, 2.0);
  const avgStr = formatPctBR(s.avgCoveragePct, 1);
  ctx.font = `800 64px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(avgStr, DL_X, aY + 64);
  const avgW = ctx.measureText(avgStr).width;
  drawRunsLine(ctx, [{ text: `${formatPctBR(s.centerPct)} `, weight: 700, color: C.cyan }, { text: 'Centro · ', weight: 400, color: C.text82 }, { text: `${formatPctBR(s.tmaPct)} `, weight: 700, color: C.yellow }, { text: 'TMA', weight: 400, color: C.text82 }], DL_X + avgW + 20, aY + 42, 18);
  drawRunsLine(ctx, [{ text: `${formatPctBR(s.localPct)} `, weight: 700, color: C.green }, { text: 'Local', weight: 400, color: C.text82 }], DL_X + avgW + 20, aY + 66, 18);

  // Right: 56-cell Heatmap
  drawTrackedMono(ctx, 'HORAS DE ATC POR SEMANA · FAIXA NOBRE (UTC / BRASÍLIA)', DR_X, 74, 15, C.text56, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `400 19px ${FONT_SANS}`;
  ctx.fillStyle = C.text64;
  ctx.fillText('Média semanal de horas online em cada hora do dia', DR_X, 104);

  const cols = s.hoursUtc.slice(0, 8);
  const brt = s.hoursBrt.slice(0, 8);
  const dayColW = 68;
  const gap = 10;
  const cellW = Math.floor((DR_W - dayColW - gap * (cols.length - 1)) / cols.length);
  const cellH = 68;
  const headY = 148;

  cols.forEach((z, ci) => {
    const cx = DR_X + dayColW + ci * (cellW + gap) + cellW / 2;
    ctx.textAlign = 'center';
    ctx.font = `700 19px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(z, cx, headY);
    ctx.font = `400 15px ${FONT_MONO}`;
    ctx.fillStyle = C.text48;
    ctx.fillText(brt[ci] ?? '', cx, headY + 21);
  });

  const gridTop = headY + 38;
  const rowStep = cellH + 14;
  let maxVal = 0;

  s.days.slice(0, 7).forEach((row, ri) => {
    const ry = gridTop + ri * rowStep;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 21px ${FONT_MONO}`;
    ctx.fillStyle = row.highlight ? C.yellow : C.text82;
    ctx.fillText(row.day, DR_X, ry + cellH / 2);

    row.values.slice(0, cols.length).forEach((val, ci) => {
      if (val > maxVal) maxVal = val;
      const cx = DR_X + dayColW + ci * (cellW + gap);
      const st = heatColors(val);
      ctx.fillStyle = st.bg;
      roundRect(ctx, cx, ry, cellW, cellH, 14);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = `${st.weight} 21px ${FONT_MONO}`;
      ctx.fillStyle = st.fg;
      ctx.fillText(formatDecimalBR(val, 1), cx + cellW / 2, ry + cellH / 2 + 1);
    });
  });

  ctx.textBaseline = 'alphabetic';
  const legY = gridTop + 7 * rowStep + 22;
  ctx.textAlign = 'left';
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('Menor', DR_X, legY);
  const swatches = ['rgba(255,255,255,0.12)', 'rgba(53,201,247,0.34)', 'rgba(13,219,110,0.5)', C.green, C.yellow];
  swatches.forEach((col, i) => {
    ctx.fillStyle = col;
    roundRect(ctx, DR_X + 66 + i * 32, legY - 12, 24, 12, 6);
    ctx.fill();
  });
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`Pico (${formatHoursBR(maxVal)})`, DR_X + 66 + swatches.length * 32 + 6, legY);

  ctx.textAlign = 'right';
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText('BRT = UTC−3', DR_X + DR_W, legY);
}

function renderTeamDC(ctx: CanvasRenderingContext2D, s: TeamSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 134);
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, DL_X, 188);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 230, DL_W, 21, 30);

  drawTrackedMono(ctx, 'DISTRIBUIÇÃO DA CARGA NA EQUIPE', DL_X, subBot + 46, 15, C.text56, 2.0);
  s.concentration.slice(0, 3).forEach((b, idx) => {
    const y = subBot + 90 + idx * 72;
    const col = accentHex(b.color);
    drawRunsLine(ctx, [{ text: b.leadBold, weight: 700, color: C.white }, { text: b.leadRest, weight: 400, color: C.text88 }], DL_X, y, 20);
    ctx.textAlign = 'right';
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = col;
    ctx.fillText(`${formatPctBR(b.pct, 0)} das horas`, DL_X + DL_W, y);
    drawProgressBar(ctx, DL_X, y + 12, DL_W, 16, b.pct / 100, col);
  });

  const ctaY = subBot + 312;
  ctx.fillStyle = C.green;
  ctx.fillRect(DL_X, ctaY, 3, 56);
  drawSubtitle(ctx, s.ctaShortText || s.ctaText, DL_X + 18, ctaY + 22, DL_W - 18, 19, 27, C.text88);

  // Right: 45-dot matrix
  const fromPilots = Math.min(s.newControllers, Math.max(0, s.fromPilotsCount));
  const directAtc = Math.max(0, s.newControllers - fromPilots);
  const pct = s.newControllers > 0 ? Math.round((fromPilots / s.newControllers) * 100) : 0;

  drawTrackedMono(ctx, 'DE PILOTO A CONTROLADOR NO ANO', DR_X, 94, 16, C.yellow, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 44px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${formatIntBR(s.newControllers)} novos controladores`, DR_X, 148);

  ctx.textAlign = 'right';
  ctx.font = `700 78px ${FONT_MONO}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(`${pct}%`, DR_X + DR_W, 128);
  ctx.font = `400 20px ${FONT_SANS}`;
  ctx.fillStyle = C.text82;
  ctx.fillText('vieram da pilotagem', DR_X + DR_W, 160);

  const totalDots = Math.min(63, Math.max(1, s.newControllers));
  const cols = 9;
  const rows = Math.ceil(totalDots / cols);
  const dotR = rows <= 5 ? 28 : 22;
  const colStep = (DR_W - dotR * 2) / (cols - 1);
  const rowStep = rows <= 5 ? 86 : 64;
  const gridH = (rows - 1) * rowStep;
  const dotStartY = 472 - gridH / 2;

  for (let i = 0; i < totalDots; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const dx = DR_X + dotR + c * colStep;
    const dy = dotStartY + r * rowStep;
    const isPilot = i < fromPilots;
    ctx.save();
    if (isPilot) {
      ctx.shadowColor = 'rgba(254, 223, 0, 0.35)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = C.yellow;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(53, 201, 247, 0.24)';
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(dx, dy, dotR - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  const legY = 816;
  ctx.fillStyle = C.yellow;
  ctx.beginPath();
  ctx.arc(DR_X + 8, legY - 7, 8, 0, Math.PI * 2);
  ctx.fill();
  drawRunsLine(
    ctx,
    [
      { text: `${formatIntBR(fromPilots)} controladores `, weight: 700, color: C.yellow },
      { text: 'voaram antes de controlar', weight: 400, color: C.text88 },
    ],
    DR_X + 26,
    legY,
    21,
  );

  const rlText = `${formatIntBR(directAtc)} iniciaram direto no ATC`;
  ctx.font = `400 21px ${FONT_SANS}`;
  const rlW = ctx.measureText(rlText).width;
  ctx.fillStyle = 'rgba(53, 201, 247, 0.3)';
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(DR_X + DR_W - rlW - 22, legY - 7, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawRunsLine(
    ctx,
    [
      { text: `${formatIntBR(directAtc)} `, weight: 700, color: C.cyan },
      { text: 'iniciaram direto no ATC', weight: 400, color: C.text88 },
    ],
    DR_X + DR_W - rlW - 4,
    legY,
    21,
  );
}

function renderPeakRecordsDC(ctx: CanvasRenderingContext2D, s: PeakRecordsSlide): void {
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.font = `800 48px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 134);
  drawRunsLine(ctx, [{ text: s.titleAccent, color: C.yellow }, { text: s.titleLine2After, color: C.white }], DL_X, 188, 48);
  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 228, DL_W, 20, 28);

  const gY = subBot + 36;
  const gColW = (DL_W - 22) / 2;
  const maxM = Math.max(s.normalMovPerDay, s.peakMovPerDay, 1);
  const maxA = Math.max(s.normalAtcPerDay, s.peakAtcPerDay, 1);

  drawTrackedMono(ctx, 'MOV. / DIA', DL_X, gY, 14, C.text56, 1.8);
  drawGaugeRow(ctx, DL_X, gY + 26, gColW, 'NORMAL', s.normalMovPerDay / maxM, formatIntBR(s.normalMovPerDay), C.barMuted, C.text64, C.white, true);
  drawGaugeRow(ctx, DL_X, gY + 54, gColW, 'PICO', s.peakMovPerDay / maxM, formatIntBR(s.peakMovPerDay), C.yellow, C.yellow, C.yellow, true);

  const g2X = DL_X + gColW + 22;
  drawTrackedMono(ctx, 'ATC / DIA', g2X, gY, 14, C.text56, 1.8);
  drawGaugeRow(ctx, g2X, gY + 26, gColW, 'NORMAL', s.normalAtcPerDay / maxA, formatHoursBR(s.normalAtcPerDay), C.barMuted, C.text64, C.white, true);
  drawGaugeRow(ctx, g2X, gY + 54, gColW, 'PICO', s.peakAtcPerDay / maxA, formatHoursBR(s.peakAtcPerDay), C.cyan, C.cyan, C.cyan, true);

  drawHorizontalRule(ctx, DL_X, gY + 86, DL_W);

  const recY = gY + 118;
  drawTrackedMono(ctx, 'DIA RECORDE', DL_X, recY, 15, C.yellow, 2.0);
  ctx.textAlign = 'left';
  ctx.font = `800 64px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatIntBR(s.movRecord.value), DL_X, recY + 64);
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText('movimentos em 1 dia', DL_X, recY + 92);
  ctx.font = `400 15px ${FONT_MONO}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.movRecord.dateLabel, DL_X, recY + 118);
  ctx.fillText(s.movRecord.shortDetail || s.movRecord.detail, DL_X, recY + 140);

  drawVerticalDivider(ctx, DL_X + DL_W / 2, recY - 6, 154);

  const rc2 = DL_X + DL_W / 2 + 22;
  drawTrackedMono(ctx, 'RECORDE ATC', rc2, recY, 15, C.green, 2.0);
  ctx.font = `800 64px ${FONT_SANS}`;
  ctx.fillStyle = C.green;
  ctx.fillText(formatHoursBR(s.atcRecord.hours), rc2, recY + 64);
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText('no mesmo dia', rc2, recY + 92);
  ctx.font = `400 15px ${FONT_MONO}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(s.atcRecord.dateLabel, rc2, recY + 118);
  ctx.fillText(s.atcRecord.shortDetail || s.atcRecord.detail, rc2, recY + 140);

  // Right: Top 8 Event Airports
  drawTrackedMono(ctx, `TOP 8 AEROPORTOS NOS ${s.peakDaysCount} DIAS DE PICO`, DR_X, 74, 16, C.text56, 2.0);
  const evList = s.eventAirports.slice(0, 8);
  const maxEv = Math.max(...evList.map((e) => e.movements), 1);
  const eStartY = 128;
  const eEndY = 804;
  const eStep = evList.length > 1 ? (eEndY - eStartY) / (evList.length - 1) : 92;

  evList.forEach((a, idx) => {
    const cy = eStartY + idx * eStep;
    const col = idx === 0 ? C.yellow : idx === 1 ? C.cyan : C.barMuted;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 26px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(a.icao, DR_X, cy);
    ctx.font = `400 22px ${FONT_SANS}`;
    ctx.fillStyle = C.text82;
    ctx.fillText(a.city, DR_X + 108, cy);
    drawProgressBar(ctx, DR_X + 324, cy - 9, 404, 19, a.movements / maxEv, col);
    ctx.textAlign = 'right';
    ctx.font = `700 25px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? C.yellow : C.white;
    ctx.fillText(formatIntBR(a.movements), DR_X + DR_W, cy);
  });
  ctx.textBaseline = 'alphabetic';
}

function renderTrainingDC(ctx: CanvasRenderingContext2D, s: TrainingSlide): void {
  // Left Editorial Column (x = 66..622)
  drawTrackedMono(ctx, s.kicker, DL_X, 74, 17, C.yellow, 2.4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${fitTextSize(ctx, s.titleLine1, 48, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(s.titleLine1, DL_X, 134);
  ctx.font = `800 ${fitTextSize(ctx, s.titleAccent, 48, DL_W, 800)}px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(s.titleAccent, DL_X, 188);

  const subBot = drawSubtitle(ctx, s.subtitle, DL_X, 232, DL_W, 20, 29);

  const r1Y = subBot + 34;
  drawHorizontalRule(ctx, DL_X, r1Y, DL_W);

  // 3 Headline KPIs
  const kY = r1Y + 40;
  const kColW = DL_W / 3;

  drawTrackedMono(ctx, 'TREINAMENTOS', DL_X, kY, 14, C.cyan, 1.8);
  ctx.font = `800 58px ${FONT_SANS}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(formatIntBR(s.trainingsTotal), DL_X, kY + 62);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.studentsTrained)} alunos`, DL_X, kY + 90);

  const k2X = DL_X + kColW + 6;
  drawTrackedMono(ctx, 'EXAMES', k2X, kY, 14, C.green, 1.8);
  ctx.font = `800 58px ${FONT_SANS}`;
  ctx.fillStyle = C.green;
  ctx.fillText(formatIntBR(s.examsTotal), k2X, kY + 62);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.examsApproved)} aprov. · ${formatIntBR(s.examsFailed)} rep.`, k2X, kY + 90);

  const k3X = DL_X + kColW * 2 + 12;
  drawTrackedMono(ctx, 'PROMOÇÕES', k3X, kY, 14, C.yellow, 1.8);
  ctx.font = `800 58px ${FONT_SANS}`;
  ctx.fillStyle = C.yellow;
  ctx.fillText(formatIntBR(s.promotionsTotal), k3X, kY + 62);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText('S1 ao C1 no ano', k3X, kY + 90);

  const r2Y = kY + 116;
  drawHorizontalRule(ctx, DL_X, r2Y, DL_W);

  // Equipe de Formação (Instrutores & Examinadores)
  const eqY = r2Y + 40;
  drawTrackedMono(ctx, 'INSTRUTORES ATIVOS', DL_X, eqY, 14, C.cyan, 1.8);
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.activeInstructors), DL_X, eqY + 58);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.trainingsTotal)} sessões conduzidas`, DL_X, eqY + 86);

  drawVerticalDivider(ctx, DL_X + DL_W / 2 - 6, eqY - 10, 108);

  const eq2X = DL_X + DL_W / 2 + 18;
  drawTrackedMono(ctx, 'EXAMINADORES ATIVOS', eq2X, eqY, 14, C.green, 1.8);
  ctx.font = `700 52px ${FONT_MONO}`;
  ctx.fillStyle = C.white;
  ctx.fillText(formatIntBR(s.activeExaminers), eq2X, eqY + 58);
  ctx.font = `400 17px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.examsTotal)} exames aplicados`, eq2X, eqY + 86);

  // Right Infographic Stage (x = 696..1534)
  // Top Half: 2 Donuts (Aprovação & Sweatbox)
  const donutCy = 166;
  const onlinePct = Math.max(0, 100 - s.sweatboxPct);

  drawDonut(ctx, DR_X + 70, donutCy, 58, 17, s.approvalRatePct, C.green, 'APROVADOS');
  const d1X = DR_X + 150;
  drawTrackedMono(ctx, 'TAXA DE APROVAÇÃO', d1X, donutCy - 40, 14, C.green, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 25px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${formatIntBR(s.examsApproved)} aprovados`, d1X, donutCy - 4);
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatIntBR(s.examsFailed)} reprovados no ano`, d1X, donutCy + 26);
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillStyle = C.green;
  ctx.fillText(`S2 ${s.examsByRating.S2} · S3 ${s.examsByRating.S3} · C1 ${s.examsByRating.C1}`, d1X, donutCy + 56);

  drawVerticalDivider(ctx, DR_X + DR_W / 2 - 4, 82, 168);

  const d2BaseX = DR_X + DR_W / 2 + 20;
  drawDonut(ctx, d2BaseX + 70, donutCy, 58, 17, s.sweatboxPct, C.cyan, 'SWEATBOX');
  const d2X = d2BaseX + 150;
  drawTrackedMono(ctx, 'AMBIENTE SIMULADO', d2X, donutCy - 40, 14, C.cyan, 1.8);
  ctx.textAlign = 'left';
  ctx.font = `700 25px ${FONT_SANS}`;
  ctx.fillStyle = C.white;
  ctx.fillText(`${formatPctBR(s.sweatboxPct, 0)} Sweatbox`, d2X, donutCy - 4);
  ctx.font = `400 18px ${FONT_SANS}`;
  ctx.fillStyle = C.text74;
  ctx.fillText(`${formatPctBR(onlinePct, 0)} na rede online`, d2X, donutCy + 26);
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.fillStyle = C.cyan;
  ctx.fillText(`${formatIntBR(s.studentsTrained)} alunos treinados`, d2X, donutCy + 56);

  drawHorizontalRule(ctx, DR_X, 282, DR_W);

  // Bottom Half: Grouped Horizontal Bars by Rating (S1..C1)
  const hdrY = 326;
  drawTrackedMono(ctx, 'EVOLUÇÃO POR RATING (S1 AO C1)', DR_X, hdrY, 16, C.text56, 2.0);

  const legendItems: Array<{ label: string; color: string }> = [
    { label: 'Treinamentos', color: C.cyan },
    { label: 'Exames', color: C.green },
    { label: 'Promoções', color: C.yellow },
  ];
  let legCursor = DR_X + DR_W;
  ctx.font = `600 16px ${FONT_SANS}`;
  for (let i = legendItems.length - 1; i >= 0; i--) {
    const it = legendItems[i];
    const tw = ctx.measureText(it.label).width;
    ctx.textAlign = 'right';
    ctx.fillStyle = C.text82;
    ctx.fillText(it.label, legCursor, hdrY);
    ctx.fillStyle = it.color;
    ctx.beginPath();
    ctx.arc(legCursor - tw - 12, hdrY - 5, 5.5, 0, Math.PI * 2);
    ctx.fill();
    legCursor -= tw + 38;
  }

  const ratings: Array<{
    code: string;
    scope: string;
    trainings: number;
    exams: number | null;
    promotions: number;
  }> = [
    { code: 'S1', scope: 'DEL / GND', trainings: s.trainingsByRating.S1, exams: null, promotions: s.promotionsByRating.S1 },
    { code: 'S2', scope: 'TWR', trainings: s.trainingsByRating.S2, exams: s.examsByRating.S2, promotions: s.promotionsByRating.S2 },
    { code: 'S3', scope: 'APP', trainings: s.trainingsByRating.S3, exams: s.examsByRating.S3, promotions: s.promotionsByRating.S3 },
    { code: 'C1', scope: 'CTR', trainings: s.trainingsByRating.C1, exams: s.examsByRating.C1, promotions: s.promotionsByRating.C1 },
  ];
  const maxRatingVal = Math.max(
    1,
    ...ratings.flatMap((r) => [r.trainings, r.exams ?? 0, r.promotions]),
  );

  const rowStartY = 376;
  const rowStep = 114;
  const barX = DR_X + 130;
  const valColW = 92;
  const barW = DR_W - 130 - valColW;

  ratings.forEach((r, idx) => {
    const y = rowStartY + idx * rowStep;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 36px ${FONT_MONO}`;
    ctx.fillStyle = C.white;
    ctx.fillText(r.code, DR_X, y + 30);
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillStyle = C.text56;
    ctx.fillText(r.scope, DR_X, y + 54);

    // Treinamentos
    drawProgressBar(ctx, barX, y, barW, 13, r.trainings / maxRatingVal, C.cyan);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = C.cyan;
    ctx.fillText(formatIntBR(r.trainings), DR_X + DR_W, y + 6.5);

    // Exames
    if (r.exams !== null) {
      drawProgressBar(ctx, barX, y + 23, barW, 13, r.exams / maxRatingVal, C.green);
      ctx.font = `700 20px ${FONT_MONO}`;
      ctx.fillStyle = C.green;
      ctx.fillText(formatIntBR(r.exams), DR_X + DR_W, y + 29.5);
    } else {
      drawProgressBar(ctx, barX, y + 23, barW, 13, 0, C.green);
      ctx.font = `400 15px ${FONT_MONO}`;
      ctx.fillStyle = C.text48;
      ctx.fillText('teórico', DR_X + DR_W, y + 29.5);
    }

    // Promoções
    drawProgressBar(ctx, barX, y + 46, barW, 13, r.promotions / maxRatingVal, C.yellow);
    ctx.font = `700 20px ${FONT_MONO}`;
    ctx.fillStyle = C.yellow;
    ctx.fillText(formatIntBR(r.promotions), DR_X + DR_W, y + 52.5);
  });
  ctx.textBaseline = 'alphabetic';
}

// ============================================================================
// PUBLIC RENDER & EXPORT API
// ============================================================================
export async function renderInfographicToCanvas(
  canvas: HTMLCanvasElement,
  slide: InfographicSlide,
  meta: EditionMeta,
  options: RenderOptions = {},
): Promise<void> {
  const format: ArtFormat = options.format ?? 'instagram';
  const { width, height } = getFormatDimensions(format);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (typeof document !== 'undefined' && 'fonts' in document) {
    await document.fonts.ready;
  }

  ctx.clearRect(0, 0, width, height);

  if (format === 'discord') {
    await drawDiscordChrome(ctx, meta, slide);
    switch (slide.kind) {
      case 'cover': renderCoverDC(ctx, slide); break;
      case 'panorama': renderPanoramaDC(ctx, slide); break;
      case 'top-airports': renderTopAirportsDC(ctx, slide); break;
      case 'flight-network': renderFlightNetworkDC(ctx, slide); break;
      case 'top-routes': renderTopRoutesDC(ctx, slide); break;
      case 'pilots-fleet': renderPilotsFleetDC(ctx, slide); break;
      case 'atc-ranking': renderAtcRankingDC(ctx, slide); break;
      case 'airspace-layers': renderAirspaceLayersDC(ctx, slide); break;
      case 'prime-time': renderPrimeTimeDC(ctx, slide); break;
      case 'team': renderTeamDC(ctx, slide); break;
      case 'peak-records': renderPeakRecordsDC(ctx, slide); break;
      case 'training': renderTrainingDC(ctx, slide); break;
      case 'closing': renderClosingDC(ctx, slide); break;
    }
  } else {
    await drawInstagramChrome(ctx, meta, slide);
    switch (slide.kind) {
      case 'cover': renderCoverIG(ctx, slide); break;
      case 'panorama': renderPanoramaIG(ctx, slide); break;
      case 'top-airports': renderTopAirportsIG(ctx, slide); break;
      case 'flight-network': renderFlightNetworkIG(ctx, slide); break;
      case 'top-routes': renderTopRoutesIG(ctx, slide); break;
      case 'pilots-fleet': renderPilotsFleetIG(ctx, slide); break;
      case 'atc-ranking': renderAtcRankingIG(ctx, slide); break;
      case 'airspace-layers': renderAirspaceLayersIG(ctx, slide); break;
      case 'prime-time': renderPrimeTimeIG(ctx, slide); break;
      case 'team': renderTeamIG(ctx, slide); break;
      case 'peak-records': renderPeakRecordsIG(ctx, slide); break;
      case 'training': renderTrainingIG(ctx, slide); break;
      case 'closing': renderClosingIG(ctx, slide); break;
    }
    if (options.showSafeZones) {
      drawSafeZones(ctx);
    }
  }
}

export async function renderInfographicToBlob(
  slide: InfographicSlide,
  meta: EditionMeta,
  options: RenderOptions = {},
): Promise<Blob> {
  const format: ArtFormat = options.format ?? 'instagram';
  const { width, height } = getFormatDimensions(format);
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  await renderInfographicToCanvas(offscreen, slide, meta, { format, showSafeZones: false });

  return new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Falha ao gerar PNG do infográfico.'));
    }, 'image/png');
  });
}

export { slideExportFilename };
