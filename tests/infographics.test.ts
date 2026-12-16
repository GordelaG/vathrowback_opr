import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultEdition } from '../shared/defaultEdition';
import { formatFooterLine, formatHoursBR, formatIntBR, formatPctBR, slideExportFilename } from '../shared/format';
import { parseEditionJson, validateEdition } from '../src/lib/editionStorage';

test('default edition contains 10 numbered minimalist infographics with zero YoY comparisons', () => {
  const edition = createDefaultEdition();
  assert.equal(edition.schemaVersion, 3);
  assert.equal(edition.meta.year, 2026);
  assert.equal(edition.slides.length, 10);

  edition.slides.forEach((slide, idx) => {
    assert.equal(slide.order, idx + 1);
    const filename = slideExportFilename(slide);
    assert.match(filename, new RegExp(`^${String(idx + 1).padStart(2, '0')}-[a-z0-9-]+\\.png$`));
  });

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

test('edition JSON backup round-trip preserves all 10 infographics and rejects invalid schemas', () => {
  const edition = createDefaultEdition();
  const restored = parseEditionJson(JSON.stringify(edition));
  assert.deepEqual(restored, edition);

  assert.throws(() => parseEditionJson('{invalid'), /JSON válido/);
  assert.throws(() => validateEdition({ schemaVersion: 2, slides: [] }), /v3/);
  assert.throws(() => validateEdition({ schemaVersion: 3, meta: { year: 1990, periodLabel: '', sourceLabel: '' }, slides: [] }), /ano/);
});
