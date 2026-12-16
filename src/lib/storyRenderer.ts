import type { ArtFormat, SlideIconType, StorySlide } from '@shared/types';
import { formatDecimalBR, formatIntBR } from '@shared/format';
import { assetUrl } from './assets';

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

export const DISCORD_WIDTH = 1920;
export const DISCORD_HEIGHT = 1080;

export function getFormatDimensions(format: ArtFormat): { width: number; height: number } {
  return format === 'discord'
    ? { width: DISCORD_WIDTH, height: DISCORD_HEIGHT }
    : { width: STORY_WIDTH, height: STORY_HEIGHT };
}

const FONT_FAMILY = '"Ubuntu Sans", system-ui, -apple-system, sans-serif';

const COLORS = {
  white: '#FFFFFF',
  whiteMuted: 'rgba(255, 255, 255, 0.90)',
  accent: '#FEDF00', // Brand highlight yellow (replaces green)
  cyan: '#24BFE8',
  cyanBar: '#00D4E6',
  red: '#E8484E',
};

export interface RenderOptions {
  format?: ArtFormat;
  showSafeZones?: boolean;
  showStickerPreview?: boolean;
}

interface RichSegment {
  text: string;
  color: string;
  weight: number;
}

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const resolved = assetUrl(src);
  if (!imageCache.has(resolved)) {
    const p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = resolved;
    });
    imageCache.set(resolved, p);
  }
  return imageCache.get(resolved)!;
}

export async function preloadStoryAssets(extraPhotos: string[] = []): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    await Promise.allSettled([
      document.fonts.load('400 36px "Ubuntu Sans"'),
      document.fonts.load('600 36px "Ubuntu Sans"'),
      document.fonts.load('700 48px "Ubuntu Sans"'),
      document.fonts.load('800 84px "Ubuntu Sans"'),
    ]);
    await document.fonts.ready;
  }
  const urls = [
    'assets/story-background.png',
    'assets/discord-background.png',
    'assets/vatbrz-logo.svg',
    'assets/default-airport-apron.jpg',
    ...extraPhotos,
  ].filter(Boolean);
  await Promise.allSettled(urls.map((u) => loadImage(u)));
}

/**
 * Parses inline tokens: **bold**, {{cyan:text}}, {{yellow:text}} / {{green:text}} (mapped to #FEDF00), {{red:text}}
 */
function parseRichText(input: string): RichSegment[] {
  const segments: RichSegment[] = [];
  const regex = /(\*\*[^*]+\*\*|\{\{(cyan|green|yellow|red):([^}]+)\}\})/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ text: input.slice(lastIdx, match.index), color: COLORS.white, weight: 400 });
    }
    const token = match[0];
    if (token.startsWith('**')) {
      segments.push({ text: token.slice(2, -2), color: COLORS.white, weight: 700 });
    } else {
      const kind = match[2];
      const inner = match[3];
      const color =
        kind === 'cyan'
          ? COLORS.cyan
          : kind === 'green' || kind === 'yellow'
            ? COLORS.accent
            : COLORS.red;
      segments.push({ text: inner, color, weight: 700 });
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < input.length) {
    segments.push({ text: input.slice(lastIdx), color: COLORS.white, weight: 400 });
  }
  return segments;
}

interface WordToken {
  text: string;
  color: string;
  weight: number;
  isSpace: boolean;
}

function wrapRichLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSize: number,
  maxWidth: number,
): WordToken[][] {
  const paragraphs = text.split('\n');
  const allLines: WordToken[][] = [];

  for (const para of paragraphs) {
    const segments = parseRichText(para);
    const words: WordToken[] = [];
    for (const seg of segments) {
      const parts = seg.text.split(/(\s+)/);
      for (const p of parts) {
        if (!p) continue;
        words.push({
          text: p,
          color: seg.color,
          weight: seg.weight,
          isSpace: /^\s+$/.test(p),
        });
      }
    }

    let currentLine: WordToken[] = [];
    let currentWidth = 0;

    for (const word of words) {
      ctx.font = `${word.weight} ${fontSize}px ${FONT_FAMILY}`;
      const w = ctx.measureText(word.text).width;

      if (currentLine.length === 0 && word.isSpace) {
        continue;
      }

      if (currentWidth + w > maxWidth && currentLine.length > 0 && !word.isSpace) {
        while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
          currentLine.pop();
        }
        allLines.push(currentLine);
        currentLine = [word];
        currentWidth = w;
      } else {
        currentLine.push(word);
        currentWidth += w;
      }
    }

    while (currentLine.length > 0 && currentLine[currentLine.length - 1].isSpace) {
      currentLine.pop();
    }
    if (currentLine.length > 0) {
      allLines.push(currentLine);
    }
  }

  return allLines;
}

function drawRichBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  anchorX: number,
  startY: number,
  fontSize: number,
  lineHeight: number,
  maxWidth: number,
  align: 'center' | 'left' = 'center',
): { bottomY: number; lineCount: number; maxRenderedWidth: number } {
  const lines = wrapRichLines(ctx, text, fontSize, maxWidth);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  let y = startY;
  let maxRenderedWidth = 0;

  for (const line of lines) {
    let totalW = 0;
    const widths: number[] = [];
    for (const tok of line) {
      ctx.font = `${tok.weight} ${fontSize}px ${FONT_FAMILY}`;
      const w = ctx.measureText(tok.text).width;
      widths.push(w);
      totalW += w;
    }
    if (totalW > maxRenderedWidth) maxRenderedWidth = totalW;

    let x = align === 'center' ? anchorX - totalW / 2 : anchorX;
    for (let i = 0; i < line.length; i++) {
      const tok = line[i];
      ctx.font = `${tok.weight} ${fontSize}px ${FONT_FAMILY}`;
      ctx.fillStyle = tok.color;
      ctx.fillText(tok.text, x, y);
      x += widths[i];
    }
    y += lineHeight;
  }

  return {
    bottomY: startY + Math.max(0, lines.length - 1) * lineHeight,
    lineCount: lines.length,
    maxRenderedWidth,
  };
}

function wrapPlainLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const rawLine of text.split('\n')) {
    const words = rawLine.trim().split(/\s+/).filter(Boolean);
    let cur = '';
    for (const word of words) {
      const candidate = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && cur) {
        out.push(cur);
        cur = word;
      } else {
        cur = candidate;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBadgeIcon(ctx: CanvasRenderingContext2D, type: SlideIconType, cx: number, cy: number, size = 104): void {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 100;
  ctx.scale(s, s);

  const isPlane = type === 'plane-plus' || type === 'plane-minus';
  const isPlus = type === 'plane-plus' || type === 'headset-plus';

  if (isPlane) {
    ctx.fillStyle = COLORS.white;
    ctx.beginPath();
    ctx.moveTo(0, -48);
    ctx.quadraticCurveTo(8, -46, 8.5, -30);
    ctx.lineTo(8.5, -14);
    ctx.lineTo(48, 8);
    ctx.lineTo(48, 19);
    ctx.lineTo(8.5, 8);
    ctx.lineTo(7, 30);
    ctx.lineTo(22, 40);
    ctx.lineTo(22, 48);
    ctx.lineTo(0, 42);
    ctx.lineTo(-22, 48);
    ctx.lineTo(-22, 40);
    ctx.lineTo(-7, 30);
    ctx.lineTo(-8.5, 8);
    ctx.lineTo(-48, 19);
    ctx.lineTo(-48, 8);
    ctx.lineTo(-8.5, -14);
    ctx.lineTo(-8.5, -30);
    ctx.quadraticCurveTo(-8, -46, 0, -48);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = COLORS.white;
    ctx.fillStyle = COLORS.white;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(0, 0, 34, Math.PI * 1.02, Math.PI * 1.98, false);
    ctx.stroke();

    drawRoundedRect(ctx, -40, -4, 15, 32, 7);
    ctx.fill();

    drawRoundedRect(ctx, 25, -4, 15, 32, 7);
    ctx.fill();

    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(32, 24);
    ctx.quadraticCurveTo(32, 42, 6, 42);
    ctx.stroke();

    drawRoundedRect(ctx, -6, 36, 18, 12, 6);
    ctx.fill();
  }

  // Plus (+) in #FEDF00 or Minus (-) in coral red
  const badgeX = 34;
  const badgeY = -26;
  ctx.fillStyle = isPlus ? COLORS.accent : COLORS.red;
  if (isPlus) {
    drawRoundedRect(ctx, badgeX - 16, badgeY - 4.5, 32, 9, 2);
    ctx.fill();
    drawRoundedRect(ctx, badgeX - 4.5, badgeY - 16, 9, 32, 2);
    ctx.fill();
  } else {
    drawRoundedRect(ctx, badgeX - 15, badgeY - 4.5, 30, 9, 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawHeroText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  centerY: number,
  baseSize: number,
  maxWidth: number,
  align: 'center' | 'left' = 'center',
): number {
  let fontSize = baseSize;
  while (fontSize > 72) {
    ctx.font = `800 ${fontSize}px ${FONT_FAMILY}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    fontSize -= 6;
  }

  ctx.font = `800 ${fontSize}px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.accent;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, centerY);

  return fontSize;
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

function drawBottomAccentBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
): void {
  const barHeight = 27;
  const y = height - barHeight;
  const grad = ctx.createLinearGradient(0, y + barHeight / 2, width, y + barHeight / 2);
  grad.addColorStop(0, '#10C658');
  grad.addColorStop(1, '#EAC315');
  ctx.fillStyle = grad;
  ctx.fillRect(0, y, width, barHeight);
}

function drawAirportBarsChart(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide,
  cfg: {
    startY: number;
    rowStep: number;
    barX: number;
    maxBarW: number;
    minBarW: number;
    barH: number;
    icaoFont: number;
    movFont: number;
    pctFont: number;
  },
): void {
  const items = (slide.airportBars ?? []).slice(0, 13);
  if (items.length === 0) return;

  const maxMov = Math.max(...items.map((i) => i.movements), 1);
  ctx.textBaseline = 'middle';

  items.forEach((item, idx) => {
    const cy = cfg.startY + idx * cfg.rowStep;

    ctx.font = `700 ${cfg.icaoFont}px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'right';
    ctx.fillText(item.icao, cfg.barX - 18, cy + 1);

    const ratio = item.movements / maxMov;
    const barW = Math.max(cfg.minBarW, Math.round(ratio * cfg.maxBarW));
    const isPos = item.pctChange === undefined || item.pctChange >= 0;

    ctx.fillStyle = isPos ? COLORS.accent : COLORS.red;
    drawRoundedRect(ctx, cfg.barX, cy - cfg.barH / 2, barW, cfg.barH, cfg.barH / 2);
    ctx.fill();

    const movText = formatIntBR(item.movements);
    ctx.font = `800 ${cfg.movFont}px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'left';
    const movX = cfg.barX + barW + 14;
    ctx.fillText(movText, movX, cy + 1);
    const movW = ctx.measureText(movText).width;

    // A missing comparison is not zero growth. PDF rankings may contain only totals.
    if (item.pctChange === undefined) return;

    const triX = movX + movW + 12;
    const triSize = 11;
    ctx.fillStyle = isPos ? COLORS.accent : COLORS.red;
    ctx.beginPath();
    if (isPos) {
      ctx.moveTo(triX + triSize, cy - 8);
      ctx.lineTo(triX + triSize * 2, cy + 9);
      ctx.lineTo(triX, cy + 9);
    } else {
      ctx.moveTo(triX, cy - 8);
      ctx.lineTo(triX + triSize * 2, cy - 8);
      ctx.lineTo(triX + triSize, cy + 9);
    }
    ctx.closePath();
    ctx.fill();

    const pctText = `${formatDecimalBR(Math.abs(item.pctChange), 2)}%`;
    ctx.font = `600 ${cfg.pctFont}px ${FONT_FAMILY}`;
    ctx.fillStyle = isPos ? COLORS.accent : COLORS.red;
    ctx.fillText(pctText, triX + triSize * 2 + 8, cy + 1);
  });
}

async function drawClippedPhoto(
  ctx: CanvasRenderingContext2D,
  photoUrl: string,
  polygon: Array<[number, number]>,
  box: { x: number; y: number; w: number; h: number },
): Promise<void> {
  try {
    const img = await loadImage(photoUrl);
    ctx.save();
    ctx.beginPath();
    polygon.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.clip();

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = box.w / box.h;

    let drawW = box.w;
    let drawH = box.h;
    let drawX = box.x;
    let drawY = box.y;

    if (imgRatio > boxRatio) {
      drawH = box.h;
      drawW = drawH * imgRatio;
      drawX = box.x - (drawW - box.w) * 0.45;
    } else {
      drawW = box.w;
      drawH = drawW / imgRatio;
      drawY = box.y - (drawH - box.h) * 0.45;
    }

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
  } catch {
    ctx.save();
    ctx.beginPath();
    polygon.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.restore();
  }
}

function drawAircraftBars(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide,
  cfg: {
    startY: number;
    rowStep: number;
    barX: number;
    maxBarW: number;
    minBarW: number;
    barH: number;
    fontSize: number;
  },
): void {
  const items = (slide.aircraftBars ?? []).slice(0, 13);
  if (items.length === 0) return;

  const maxMov = Math.max(...items.map((i) => i.movements), 1);
  ctx.textBaseline = 'middle';

  items.forEach((item, idx) => {
    const cy = cfg.startY + idx * cfg.rowStep;

    ctx.font = `600 ${cfg.fontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'right';
    ctx.fillText(item.icao, cfg.barX - 12, cy + 1);

    const ratio = item.movements / maxMov;
    const barW = Math.max(cfg.minBarW, Math.round(ratio * cfg.maxBarW));
    ctx.fillStyle = idx === 0 ? COLORS.accent : COLORS.cyanBar;
    drawRoundedRect(ctx, cfg.barX, cy - cfg.barH / 2, barW, cfg.barH, cfg.barH / 2);
    ctx.fill();

    ctx.font = `600 ${cfg.fontSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'left';
    ctx.fillText(String(item.movements), cfg.barX + barW + 10, cy + 1);
  });
}

function drawStickerMockup(ctx: CanvasRenderingContext2D, slide: StorySlide): void {
  const sticker = slide.stickerPreview;
  if (!sticker) return;

  ctx.save();
  if (sticker.type === 'poll') {
    const w = 468;
    const x = (STORY_WIDTH - w) / 2;
    const headerH = sticker.title.length > 26 ? 124 : 96;
    const opts = sticker.options ?? ['Sim', 'Não'];
    const optH = 74;
    const optGap = 16;
    const bodyPad = 24;
    const totalH = headerH + bodyPad * 2 + opts.length * optH + (opts.length - 1) * optGap;
    const y = 1215;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;

    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, x, y, w, totalH, 28);
    ctx.fill();
    ctx.shadowColor = 'transparent';

    const isAccentHeader = sticker.headerColor === 'green';
    ctx.save();
    drawRoundedRect(ctx, x, y, w, totalH, 28);
    ctx.clip();
    ctx.fillStyle = isAccentHeader ? COLORS.accent : '#181A1F';
    ctx.fillRect(x, y, w, headerH);
    ctx.restore();

    ctx.font = `700 31px ${FONT_FAMILY}`;
    ctx.fillStyle = isAccentHeader ? '#090C19' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleLines = wrapPlainLines(ctx, sticker.title, w - 48);
    const lh = 38;
    const startTy = y + headerH / 2 - ((titleLines.length - 1) * lh) / 2;
    titleLines.forEach((ln, i) => ctx.fillText(ln, STORY_WIDTH / 2, startTy + i * lh));

    opts.forEach((opt, i) => {
      const oy = y + headerH + bodyPad + i * (optH + optGap);
      ctx.fillStyle = '#F2F3F5';
      drawRoundedRect(ctx, x + 22, oy, w - 44, optH, 16);
      ctx.fill();

      ctx.font = `600 26px ${FONT_FAMILY}`;
      ctx.fillStyle = '#181A1F';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(opt, x + 44, oy + optH / 2);
    });
  } else if (sticker.type === 'caption') {
    const lines = sticker.title.split('\n');
    const y = 1340;
    ctx.font = `800 44px ${FONT_FAMILY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    lines.forEach((line, i) => {
      const tw = ctx.measureText(line).width;
      const bw = tw + 52;
      const bh = 74;
      const bx = (STORY_WIDTH - bw) / 2;
      const by = y + i * 68;

      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, bx, by, bw, bh, 18);
      ctx.fill();

      ctx.fillStyle = '#111111';
      ctx.fillText(line, STORY_WIDTH / 2, by + bh / 2 + 2);
    });
  }
  ctx.restore();
}

function drawSafeZones(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(254, 223, 0, 0.45)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);

  ctx.fillRect(0, 0, STORY_WIDTH, 250);
  ctx.beginPath();
  ctx.moveTo(0, 250);
  ctx.lineTo(STORY_WIDTH, 250);
  ctx.stroke();

  ctx.fillRect(0, STORY_HEIGHT - 250, STORY_WIDTH, 250);
  ctx.beginPath();
  ctx.moveTo(0, STORY_HEIGHT - 250);
  ctx.lineTo(STORY_WIDTH, STORY_HEIGHT - 250);
  ctx.stroke();

  ctx.strokeRect(60, 250, STORY_WIDTH - 120, STORY_HEIGHT - 500);

  ctx.setLineDash([]);
  ctx.font = `600 22px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(254, 223, 0, 0.85)';
  ctx.textAlign = 'left';
  ctx.fillText('ZONA SEGURA INSTAGRAM STORIES (TOP 250px)', 76, 232);
  ctx.fillText('ÁREA DE RESPOSTA / AÇÕES STORIES (BOTTOM 250px)', 76, STORY_HEIGHT - 266);
  ctx.restore();
}

async function renderInstagramStory(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide,
  options: RenderOptions,
): Promise<void> {
  // 1. Reusable Base Background Image (1080x1920)
  try {
    const bg = await loadImage('/assets/story-background.png');
    ctx.drawImage(bg, 0, 0, STORY_WIDTH, STORY_HEIGHT);
  } catch {
    const grad = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT);
    grad.addColorStop(0, '#0006CE');
    grad.addColorStop(0.25, '#0104B1');
    grad.addColorStop(0.5, '#000489');
    grad.addColorStop(0.75, '#00035E');
    grad.addColorStop(1, '#00023B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  }

  const isCompactTop = slide.layout === 'airport-bars' || slide.layout === 'aircraft-bars-photo';

  // 2. Header
  const headerY = isCompactTop ? 314 : 514;
  ctx.font = `800 84px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(slide.header, STORY_WIDTH / 2, headerY);

  // 3. Hero Big Yellow (#FEDF00) Stat
  const heroCenterY = isCompactTop ? 462 : 684;
  const heroBaseSize = isCompactTop ? 220 : 244;
  drawHeroText(ctx, slide.hero, STORY_WIDTH / 2, heroCenterY, heroBaseSize, 960, 'center');

  // 4. Subtitle
  const subtitleStartY = isCompactTop ? 604 : 856;
  const subtitleSize = isCompactTop ? 52 : 55;
  const subtitleLH = isCompactTop ? 64 : 68;
  ctx.font = `800 ${subtitleSize}px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const subtitleLines = wrapPlainLines(ctx, slide.subtitle, 920);
  subtitleLines.forEach((line, idx) => {
    ctx.fillText(line, STORY_WIDTH / 2, subtitleStartY + idx * subtitleLH);
  });
  const subtitleBottomY = subtitleStartY + Math.max(0, subtitleLines.length - 1) * subtitleLH;

  // 5. Icon + Rich Body Paragraph
  const bodyFontSize = isCompactTop ? 34 : 36;
  const bodyLH = isCompactTop ? 45 : 48;
  const bodyStartY = subtitleBottomY + (isCompactTop ? 68 : 102);
  const bodyCenterX = 602;
  const bodyMaxW = 720;

  const { bottomY: bodyBottomY, lineCount } = drawRichBlock(
    ctx,
    slide.body,
    bodyCenterX,
    bodyStartY,
    bodyFontSize,
    bodyLH,
    bodyMaxW,
    'center',
  );

  const bodyTopVisual = bodyStartY - bodyFontSize * 0.78;
  const iconCenterY = (bodyTopVisual + bodyBottomY) / 2 + 4;
  const iconSize = lineCount >= 3 ? 108 : 98;
  drawBadgeIcon(ctx, slide.icon, 168, iconCenterY, iconSize);

  // 6. Footnote
  const footnoteY = bodyBottomY + (isCompactTop ? 44 : 48);
  ctx.font = `400 22px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.whiteMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(slide.footnote, bodyCenterX, footnoteY);

  // 7. Layout-Specific Data Visualizations
  if (slide.layout === 'airport-bars') {
    drawAirportBarsChart(ctx, slide, {
      startY: Math.max(996, footnoteY + 84),
      rowStep: 45.5,
      barX: 250,
      maxBarW: 408,
      minBarW: 36,
      barH: 24,
      icaoFont: 32,
      movFont: 30,
      pctFont: 29,
    });
  } else if (slide.layout === 'aircraft-bars-photo') {
    const bandTop = Math.max(972, footnoteY + 76);
    const bandHeight = 520;
    await drawClippedPhoto(
      ctx,
      slide.photoUrl || '/assets/default-airport-apron.jpg',
      [
        [572, bandTop],
        [STORY_WIDTH, bandTop],
        [STORY_WIDTH, bandTop + bandHeight],
        [240, bandTop + bandHeight],
      ],
      { x: 240, y: bandTop, w: STORY_WIDTH - 240, h: bandHeight },
    );
    drawAircraftBars(ctx, slide, {
      startY: bandTop + 14,
      rowStep: 40,
      barX: 122,
      maxBarW: 372,
      minBarW: 28,
      barH: 19,
      fontSize: 24,
    });
  }

  // 8. Bottom green-to-yellow brand accent bar
  drawBottomAccentBar(ctx, STORY_WIDTH, STORY_HEIGHT);

  // 9. Optional preview-only overlays
  if (options.showStickerPreview && slide.layout === 'centered') {
    drawStickerMockup(ctx, slide);
  }
  if (options.showSafeZones) {
    drawSafeZones(ctx);
  }
}

async function renderDiscordPost(
  ctx: CanvasRenderingContext2D,
  slide: StorySlide,
): Promise<void> {
  // 1. Reusable Discord Base Background Image (1920x1080)
  try {
    const bg = await loadImage('/assets/discord-background.png');
    ctx.drawImage(bg, 0, 0, DISCORD_WIDTH, DISCORD_HEIGHT);
  } catch {
    const grad = ctx.createLinearGradient(0, 0, 0, DISCORD_HEIGHT);
    grad.addColorStop(0, '#0006CE');
    grad.addColorStop(0.55, '#000489');
    grad.addColorStop(1, '#00023B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, DISCORD_WIDTH, DISCORD_HEIGHT);
  }

  if (slide.layout === 'airport-bars') {
    // --- DISCORD 16:9 SPLIT LAYOUT: TOP AIRPORTS BAR CHART ---
    const leftCenterX = 468;

    ctx.font = `800 58px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(slide.header, leftCenterX, 224);

    drawHeroText(ctx, slide.hero, leftCenterX, 344, 176, 740, 'center');

    ctx.font = `800 42px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const subLines = wrapPlainLines(ctx, slide.subtitle, 740);
    subLines.forEach((ln, i) => ctx.fillText(ln, leftCenterX, 468 + i * 52));
    const subBottom = 468 + Math.max(0, subLines.length - 1) * 52;

    const bodyStartY = subBottom + 66;
    const { bottomY: bodyBottom, lineCount } = drawRichBlock(
      ctx,
      slide.body,
      512,
      bodyStartY,
      30,
      40,
      590,
      'center',
    );

    const iconCy = (bodyStartY - 24 + bodyBottom) / 2 + 4;
    drawBadgeIcon(ctx, slide.icon, 146, iconCy, lineCount >= 3 ? 92 : 84);

    ctx.font = `400 20px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.whiteMuted;
    ctx.textAlign = 'center';
    ctx.fillText(slide.footnote, 512, bodyBottom + 42);

    await drawVatbrzLogo(ctx, leftCenterX - 150, 902, 300);

    // Subtle vertical divider between editorial column & chart column
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(896, 128);
    ctx.lineTo(896, 952);
    ctx.stroke();
    ctx.restore();

    drawAirportBarsChart(ctx, slide, {
      startY: 162,
      rowStep: 62.5,
      barX: 1032,
      maxBarW: 412,
      minBarW: 40,
      barH: 26,
      icaoFont: 30,
      movFont: 29,
      pctFont: 28,
    });
    drawBottomAccentBar(ctx, DISCORD_WIDTH, DISCORD_HEIGHT);
    return;
  }

  if (slide.layout === 'aircraft-bars-photo') {
    // --- DISCORD 16:9 EDITORIAL SPLIT: AIRCRAFT BARS + FULL-HEIGHT DIAGONAL PHOTO ---
    await drawClippedPhoto(
      ctx,
      slide.photoUrl || '/assets/default-airport-apron.jpg',
      [
        [1235, 0],
        [DISCORD_WIDTH, 0],
        [DISCORD_WIDTH, DISCORD_HEIGHT],
        [875, DISCORD_HEIGHT],
      ],
      { x: 875, y: 0, w: DISCORD_WIDTH - 875, h: DISCORD_HEIGHT },
    );

    // Subtle left edge shadow along the diagonal cut for crisp contrast
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 223, 0, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1235, 0);
    ctx.lineTo(875, DISCORD_HEIGHT);
    ctx.stroke();
    ctx.restore();

    const leftX = 88;

    ctx.font = `800 50px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(slide.header, leftX, 114);

    drawHeroText(ctx, slide.hero, leftX, 212, 138, 960, 'left');

    ctx.font = `800 35px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.white;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const subLines = wrapPlainLines(ctx, slide.subtitle, 860);
    subLines.forEach((ln, i) => ctx.fillText(ln, leftX, 306 + i * 44));
    const subBottom = 306 + Math.max(0, subLines.length - 1) * 44;

    const bodyStartY = subBottom + 54;
    const { bottomY: bodyBottom } = drawRichBlock(
      ctx,
      slide.body,
      leftX + 94,
      bodyStartY,
      28,
      36,
      780,
      'left',
    );
    drawBadgeIcon(ctx, slide.icon, leftX + 38, (bodyStartY - 20 + bodyBottom) / 2 + 2, 74);

    ctx.font = `400 19px ${FONT_FAMILY}`;
    ctx.fillStyle = COLORS.whiteMuted;
    ctx.textAlign = 'left';
    ctx.fillText(slide.footnote, leftX + 94, bodyBottom + 34);

    drawAircraftBars(ctx, slide, {
      startY: Math.max(488, bodyBottom + 78),
      rowStep: 34.5,
      barX: 168,
      maxBarW: 605,
      minBarW: 32,
      barH: 19,
      fontSize: 22,
    });

    await drawVatbrzLogo(ctx, leftX, 938, 255);
    drawBottomAccentBar(ctx, DISCORD_WIDTH, DISCORD_HEIGHT);
    return;
  }

  // --- DISCORD 16:9 CENTERED HERO LAYOUT (13 Standard Slides) ---
  const cx = DISCORD_WIDTH / 2;

  ctx.font = `800 66px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(slide.header, cx, 198);

  drawHeroText(ctx, slide.hero, cx, 354, 212, 1660, 'center');

  // Subtitle: keep clean 1-2 lines centered across widescreen
  ctx.font = `800 50px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.white;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const subLines = wrapPlainLines(ctx, slide.subtitle.replace(/\n/g, ' '), 1440);
  const subStartY = 512;
  subLines.forEach((ln, i) => ctx.fillText(ln, cx, subStartY + i * 62));
  const subBottom = subStartY + Math.max(0, subLines.length - 1) * 62;

  // Icon + Rich Body centered cleanly as a unified horizontal group
  const bodyFontSize = 35;
  const bodyLH = 47;
  const bodyStartY = subBottom + 86;
  const bodyMaxW = 980;
  const bodyCenterX = cx + 48;

  const { bottomY: bodyBottom, lineCount, maxRenderedWidth } = drawRichBlock(
    ctx,
    slide.body,
    bodyCenterX,
    bodyStartY,
    bodyFontSize,
    bodyLH,
    bodyMaxW,
    'center',
  );

  const bodyLeftEdge = bodyCenterX - maxRenderedWidth / 2;
  const iconX = Math.max(220, bodyLeftEdge - 78);
  const bodyTopVisual = bodyStartY - bodyFontSize * 0.78;
  const iconCy = (bodyTopVisual + bodyBottom) / 2 + 4;
  drawBadgeIcon(ctx, slide.icon, iconX, iconCy, lineCount >= 3 ? 104 : 94);

  // Footnote
  const footnoteY = bodyBottom + 48;
  ctx.font = `400 22px ${FONT_FAMILY}`;
  ctx.fillStyle = COLORS.whiteMuted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(slide.footnote, cx, footnoteY);

  // Bottom Centered VATBRZ Logo
  await drawVatbrzLogo(ctx, cx - 165, 900, 330);
  drawBottomAccentBar(ctx, DISCORD_WIDTH, DISCORD_HEIGHT);
}

export async function renderStoryToCanvas(
  canvas: HTMLCanvasElement,
  slide: StorySlide,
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

  if (format === 'discord') {
    await renderDiscordPost(ctx, slide);
  } else {
    await renderInstagramStory(ctx, slide, options);
  }
}

export async function renderSlideToBlob(slide: StorySlide, options: RenderOptions = {}): Promise<Blob> {
  if (slide.status !== 'ready') throw new Error('Confira e complete os dados deste card antes de exportar.');
  const format: ArtFormat = options.format ?? 'instagram';
  const { width, height } = getFormatDimensions(format);
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  await renderStoryToCanvas(offscreen, slide, { ...options, format });

  return new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Falha ao gerar PNG do canvas.'));
    }, 'image/png');
  });
}

export function slideFilename(slide: StorySlide, year: number, format: ArtFormat = 'instagram'): string {
  const num = String(slide.order).padStart(2, '0');
  return `vatbrz-retrospectiva-${year}-${format}-${num}-${slide.id}.png`;
}
