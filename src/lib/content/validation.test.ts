import { describe, expect, it } from 'vitest';
import { levels, levelText } from './levels';
import { validateLevel } from './validation';

function config(id: string) {
  const level = levels.find((candidate) => candidate.id === id);
  if (!level) throw new Error(`Missing level ${id}`);
  return level;
}

it('registers 56 sequential missions and introduces each command before it is used', () => {
  expect(levels).toHaveLength(56);
  expect(new Set(levels.map(({ id }) => id)).size).toBe(56);
  const known = new Set<string>();
  for (const [index, level] of levels.entries()) {
    expect(level.order).toBe(index + 1);
    const englishTitle = level.translations.en?.title;
    if (!englishTitle) throw new Error(`Missing English title for ${level.id}`);
    const titleSlug = englishTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    expect(level.id).toBe(`${String(level.order).padStart(2, '0')}-${titleSlug}`);
    for (const op of level.unlocks) {
      expect(known.has(op), `${level.id} teaches ${op} twice`).toBe(false);
      expect(level.availableOps, level.id).toContain(op);
      known.add(op);
    }
    for (const op of level.availableOps) expect(known.has(op), `${level.id} uses ${op} before its introduction`).toBe(true);
    if (level.allowIndirect) expect(index).toBeGreaterThanOrEqual(33);
  }
  expect(known.size).toBe(13);
  expect(config('47-return-date').unlocks).toEqual(['mod']);
  expect(config('48-weekly-workload').unlocks).toEqual(['jumpEmpty']);
  expect(levels.find(({ id }) => id === '45-sorting-central')?.memorySlots).toHaveLength(25);
});

describe('level memory layout', () => {
  const inspirationOrders = [3, 6, 7, 12, 13, 14, 15, 20, 22, 25, 26, 27, 28, 30, 32, 33, 37, 38, 39, 40, 41, 42, 43, 44, 45];

  it('shows memory only for levels that declare it', () => {
    expect(config('01-the-intake-switch').memorySlots).toEqual([]);
    expect(config('02-the-recurring-file').memorySlots).toEqual([]);
    expect(config('04-the-interim-archive').memorySlots).toEqual([0, 1, 2, 3, 4, 5]);
    expect(config('03-stamp-order').initialMemory).toEqual({ 0: 'S', 1: 'O', 2: 'X', 3: 'P', 4: 'T' });
    expect(levels.every(validateLevel)).toBe(true);
  });

  it('includes all 25 selected inspirations', () => {
    const additions = levels.filter(({ order }) => inspirationOrders.includes(order));
    expect(additions.map(({ source }) => source?.level).sort((a, b) => Number(a) - Number(b))).toEqual([
      3, 8, 10, 12, 13, 14, 16, 17, 20, 21, 22, 23, 25, 28, 30, 31, 32, 34, 35, 36, 37, 38, 39, 40, 41,
    ]);
    for (const level of additions) {
      expect(level.legacy).toBe(false);
    }
  });

  it('marks original HRM tasks with their original level numbers', () => {
    expect(levels.filter(({ legacy }) => legacy).map(({ id, source }) => [id, source?.level])).toEqual([
      ['01-the-intake-switch', 1], ['02-the-recurring-file', 2], ['05-one-chair-two-receipts', 6], ['08-the-zero-point', 7],
    ]);
  });

  it('rejects initial values in unavailable slots and legacy levels without a source', () => {
    const level = config('34-channel-codes');
    expect(validateLevel({ ...level, initialMemory: { 5: 'A' } })).toBe(false);
    expect(validateLevel({ ...level, initialMemory: { 0: 'AB' } })).toBe(false);
    expect(validateLevel({ ...level, initialMemory: { '01': 'A' } })).toBe(false);
    expect(validateLevel({ ...level, legacy: true, source: undefined })).toBe(false);
  });

  it('rejects malformed optional source and feedback sections', () => {
    const level = config('34-channel-codes');
    expect(validateLevel({ ...level, source: null })).toBe(false);
    expect(validateLevel({ ...level, feedback: null })).toBe(false);
  });

  it('rejects warehouse grids that cannot fit the available memory slots', () => {
    const level = config('32-warehouse-coordinates');
    expect(validateLevel({ ...level, warehouseGrid: { columns: 4, rows: 1 } })).toBe(false);
    expect(validateLevel({ ...level, warehouseGrid: { columns: 0, rows: 5 } })).toBe(false);
  });

  it('rejects duplicate or invalid memory addresses', () => {
    expect(validateLevel({ ...config('04-the-interim-archive'), memorySlots: [0, 0] })).toBe(false);
    expect(validateLevel({ ...config('04-the-interim-archive'), memorySlots: [-1] })).toBe(false);
  });
});

describe('level translations', () => {
  const de = { title: 'Sample title', department: 'Sample department', description: 'Sample description', objective: 'Sample objective' };

  it('ships German and English values for each existing level field', () => {
    for (const level of levels) {
      expect(Object.keys(level.translations.en ?? {}).sort(), level.id).toEqual(Object.keys(de).sort());
      expect(levelText(level, 'de'), level.id).toEqual(level.translations.de);
      expect(levelText(level, 'en'), level.id).toEqual(level.translations.en);
    }
  });

  it('accepts a complete German block with a partial English override', () => {
    const level = { ...config('01-the-intake-switch'), translations: { de, en: { department: 'Office' } } };
    expect(validateLevel(level)).toBe(true);
    expect(levelText(level, 'en')).toEqual({ ...de, department: 'Office' });
    expect(levelText(level, 'de')).toEqual(de);
    expect(levelText({ translations: { de } }, 'en')).toEqual(de);
  });

  it.each([
    { en: de },
    { de: { ...de, title: ' ' } },
    { de, en: { title: '' } },
    { de, en: { heading: 'Title' } },
    { de, eng: { title: 'Title' } },
  ])('rejects incomplete or invalid translation blocks', (translations) => {
    expect(validateLevel({ ...config('01-the-intake-switch'), translations })).toBe(false);
  });

  it('validates inline hint text, scope and unique IDs within a level', () => {
    const level = { ...config('02-the-recurring-file'), translations: { de } };
    const hint = { id: 'loop', error: 'program-ended-early', test: 'hidden', text: { de: 'Sample hint' } };
    expect(validateLevel({ ...level, feedback: { hints: [hint] } })).toBe(true);
    for (const hints of [[hint, hint], [{ ...hint, test: 'other' }], [{ ...hint, text: { en: 'Loop.' } }],
      [{ ...hint, text: { de: 'Sample hint', en: ' ' } }], [{ ...hint, text: { de: 'Sample hint', eng: 'Loop.' } }]]) {
      expect(validateLevel({ ...level, feedback: { hints } })).toBe(false);
    }
  });
});

describe('localized level hints', () => {
  const bilingualHint = { de: 'Sample hint', en: 'Override hint' };

  it('accepts optional, fully localized intro and additional hints', () => {
    const level = config('03-stamp-order');
    expect(validateLevel(level)).toBe(true);
    expect(validateLevel({ ...level, introHint: bilingualHint })).toBe(true);
    expect(validateLevel({ ...level, additionalHints: [bilingualHint] })).toBe(true);
    expect(validateLevel({ ...level, introHint: bilingualHint, additionalHints: [bilingualHint] })).toBe(true);
  });

  it('rejects empty or partially localized hints', () => {
    const level = config('03-stamp-order');
    expect(validateLevel({ ...level, introHint: { de: 'Sample hint' } })).toBe(false);
    expect(validateLevel({ ...level, introHint: { de: ' ', en: 'Hint' } })).toBe(false);
    expect(validateLevel({ ...level, additionalHints: [{ de: 'Sample hint', en: '' }] })).toBe(false);
    expect(validateLevel({ ...level, additionalHints: bilingualHint })).toBe(false);
  });
});

describe('level bonus configuration', () => {
  it('requires both goals', () => {
    expect(validateLevel({ ...config('01-the-intake-switch'), challenge: { speed: 12 } })).toBe(false);
    expect(validateLevel({ ...config('01-the-intake-switch'), challenge: { size: 6 } })).toBe(false);
    expect(validateLevel({ ...config('01-the-intake-switch'), challenge: { size: -1, speed: 12 } })).toBe(false);
  });
});

describe('level examples', () => {
  it('requires at least one example with integer input and output arrays', () => {
    expect(validateLevel({ ...config('01-the-intake-switch'), examples: [] })).toBe(false);
    expect(validateLevel({ ...config('01-the-intake-switch'), examples: [{ inbox: [1, '2'], outbox: [1, 2] }] })).toBe(false);
    expect(validateLevel({ ...config('01-the-intake-switch'), examples: [{ inbox: [1, 2], outbox: [1, 2.5] }] })).toBe(false);
  });
});

describe('generated pair sums', () => {
  it('requires complete pairs in every visible and hidden case', () => {
    const config = levels.find(({ id }) => id === '05-one-chair-two-receipts');
    if (!config?.testPlan) throw new Error('Missing accounting test plan');
    const { testPlan } = config;

    expect(validateLevel({ ...config, testPlan })).toBe(true);
    expect(validateLevel({ ...config, testPlan: { ...testPlan, visibleLength: 3 } })).toBe(false);
    expect(validateLevel({ ...config, testPlan: { ...testPlan, hiddenLengths: [5] } })).toBe(false);
    expect(validateLevel({ ...config, testPlan: { ...testPlan, expectedOutput: 'input => input' } })).toBe(false);
  });

  it('rejects invalid generated-input and case configuration', () => {
    const config = levels.find(({ testPlan }) => testPlan?.input.kind === 'generated');
    if (!config?.testPlan || config.testPlan.input.kind !== 'generated') throw new Error('Missing generated input test plan');
    const { testPlan } = config;

    for (const invalidPlan of [
      { ...testPlan, input: { ...testPlan.input, generate: undefined } },
      { ...testPlan, inputMultiple: 0 },
      { ...testPlan, benchmarkInputs: [] },
      { ...testPlan, edgeInputs: [['invalid']] },
      { ...testPlan, hiddenLengths: Array.from({ length: 33 }, () => 2) },
    ]) {
      expect(validateLevel({ ...config, testPlan: invalidPlan })).toBe(false);
    }
  });
});

describe('trailing values in generated input', () => {
  it('reserves room for random input and respects the range and uniqueness rules', () => {
    const level = config('01-the-intake-switch');
    if (!level.testPlan) throw new Error('Missing input test plan');
    const { testPlan } = level;

    expect(validateLevel({ ...level, testPlan: { ...testPlan, input: { ...testPlan.input, trailingValues: [0] } } })).toBe(true);
    for (const trailingValues of [[0, 0], [99], [0, 1, 2]]) {
      expect(validateLevel({ ...level, testPlan: { ...testPlan, input: { ...testPlan.input, trailingValues } } })).toBe(false);
    }
  });

  it('rejects invalid constrained input definitions', () => {
    const level = levels.find(({ id }) => id === '05-one-chair-two-receipts');
    if (!level?.testPlan || level.testPlan.input.kind === 'generated') throw new Error('Missing constrained input plan');
    const { testPlan } = level;

    expect(validateLevel({ ...level, testPlan: { ...testPlan, input: { ...testPlan.input, min: 10, max: 9 } } })).toBe(false);
    expect(validateLevel({ ...level, testPlan: { ...testPlan, input: { ...testPlan.input, unique: 'yes' } } })).toBe(false);
    expect(validateLevel({
      ...level,
      testPlan: { ...testPlan, input: { kind: 'choices', values: [1, 1], unique: false } },
    })).toBe(false);
  });
});
