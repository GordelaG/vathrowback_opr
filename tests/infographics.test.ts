import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultEdition } from '../shared/defaultEdition';
import { formatFooterLine, formatHoursBR, formatIntBR, formatPctBR, slideExportFilename } from '../shared/format';
import { parseEditionJson, validateEdition } from '../src/lib/editionStorage';
import { buildStudioUrl, resolveRouteFromUrl } from '../src/lib/slideLinks';

test('default edition contains 13 numbered minimalist infographics with cover, closing, and zero YoY comparisons', () => {
  const edition = createDefaultEdition();
  assert.equal(edition.schemaVersion, 3);
  assert.equal(edition.meta.year, 2026);
  assert.equal(edition.slides.length, 13);

  edition.slides.forEach((slide, idx) => {
    assert.equal(slide.order, idx + 1);
    const filename = slideExportFilename(slide);
    assert.match(filename, new RegExp(`^${String(idx + 1).padStart(2, '0')}-[a-z0-9-]+\\.png$`));
  });

  const cover = edition.slides[0];
  assert.equal(cover.kind, 'cover');
  assert.equal(slideExportFilename(cover), '01-capa-retrospectiva-2026.png');
  assert.equal(formatFooterLine(edition.meta, cover), 'Série Especial de Retrospectiva · VATSIM Brasil 2026');

  const training = edition.slides.find((s) => s.kind === 'training');
  assert.ok(training, 'training slide must exist');
  assert.equal(slideExportFilename(training), '12-departamento-de-treinamento.png');
  assert.equal(training.trainingsTotal, 64);
  assert.equal(training.studentsTrained, 39);
  assert.equal(training.examsTotal, 32);
  assert.equal(training.examsApproved, 30);
  assert.equal(training.examsFailed, 2);
  assert.equal(training.approvalRatePct, 94);
  assert.equal(training.promotionsTotal, 52);
  assert.equal(training.activeInstructors, 7);
  assert.equal(training.activeExaminers, 5);
  assert.equal(training.sweatboxPct, 64);
  assert.equal(
    formatFooterLine(edition.meta, training),
    'Dados de 01/01/2026 a 16/12/2026 · Fonte: ClickUp · Fichas de Alunos (321 fichas)',
  );

  const closing = edition.slides[edition.slides.length - 1];
  assert.equal(closing.kind, 'closing');
  assert.equal(slideExportFilename(closing), '13-encerramento-agradecimento.png');

  // Schedule days 1..5 are monotonic and match the 5-day cover roadmap
  const days = edition.slides.map((s) => s.scheduleDay);
  assert.deepEqual(days, [1, 1, 1, 2, 2, 3, 4, 4, 4, 4, 5, 5, 5]);

  const serialized = JSON.stringify(edition);
  assert.doesNotMatch(serialized, /2025|ano anterior|ano passado|comparativo anual/i);
  assert.doesNotMatch(serialized, /—|–/);
});

test('formatting helpers produce pt-BR numbers, hours, percentages and footer', () => {
  assert.equal(formatIntBR(190473), '190.473');
  assert.equal(formatHoursBR(653.3), '653,3h');
  assert.equal(formatPctBR(71.56, 1), '71,6%');
  assert.equal(formatPctBR(44, 0), '44%');
  assert.equal(
    formatFooterLine({ year: 2026, periodLabel: '01/01/2026 a 09/12/2026', sourceLabel: 'VATSIM Brasil' }),
    'Dados de 01/01/2026 a 09/12/2026 · Fonte: VATSIM Brasil',
  );
});

test('edition JSON backup round-trip preserves all 13 infographics and rejects invalid schemas', () => {
  const edition = createDefaultEdition();
  const restored = parseEditionJson(JSON.stringify(edition));
  assert.deepEqual(restored, edition);

  assert.throws(() => parseEditionJson('{invalid'), /JSON válido/);
  assert.throws(() => validateEdition({ schemaVersion: 2, slides: [] }), /v3/);
  assert.throws(() => validateEdition({ schemaVersion: 3, meta: { year: 1990, periodLabel: '', sourceLabel: '' }, slides: [] }), /ano/);
});

test('per-slide shareable links build clean URLs and resolve by slug, id, number, or hash', () => {
  const edition = createDefaultEdition();
  const training = edition.slides.find((s) => s.id === 'training')!;

  const igUrl = buildStudioUrl('https://gordelag.github.io/vathrowback_opr/', {
    view: 'studio',
    slide: training,
    format: 'instagram',
  });
  assert.equal(igUrl, 'https://gordelag.github.io/vathrowback_opr/?slide=departamento-de-treinamento');

  const dcUrl = buildStudioUrl('https://gordelag.github.io/vathrowback_opr/', {
    view: 'studio',
    slide: training,
    format: 'discord',
  });
  assert.equal(dcUrl, 'https://gordelag.github.io/vathrowback_opr/?slide=departamento-de-treinamento&format=discord');

  assert.equal(resolveRouteFromUrl(edition.slides, '?slide=departamento-de-treinamento').slideId, 'training');
  assert.equal(resolveRouteFromUrl(edition.slides, '?slide=training&format=discord').format, 'discord');
  assert.equal(resolveRouteFromUrl(edition.slides, '?slide=12').slideId, 'training');
  assert.equal(resolveRouteFromUrl(edition.slides, '?slide=01').slideId, 'cover');
  assert.equal(resolveRouteFromUrl(edition.slides, '?slide=13').slideId, 'closing');
  assert.equal(resolveRouteFromUrl(edition.slides, '', '#/departamento-de-treinamento').slideId, 'training');
  assert.equal(resolveRouteFromUrl(edition.slides, '?view=gallery').view, 'gallery');
});
