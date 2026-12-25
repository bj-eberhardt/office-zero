import { describe, expect, it } from 'vitest';
import { parseProgramText } from '#lib/core/programText';
import { evaluate, run } from '#lib/core/interpreter';
import type { LevelConfig, Program } from '#lib/core/types';
import { resolveLevel } from './rounds';
import { levels } from './levels';
import { validateLevel } from './validation';
import { getFastestReference, referencePrograms } from '#lib/debug/references';
import editorial from '../../../tests/fixtures/editorial-expectations.json';

const levelFiles = import.meta.glob('./levels/*.json', { eager: true, import: 'default' });
const levelSources = import.meta.glob<string>('./levels/*.json', { eager: true, import: 'default', query: '?raw' });

function verifyReferencePrograms(config: LevelConfig) {
  const seeds = config.testPlan
    ? config.source?.game === 'Human Resource Machine' || config.order >= 46
      ? Array.from({ length: 64 }, (_, index) => Math.imul(index, 0x9e3779b9) >>> 0)
      : [0, 123, 456]
    : [0];
  const rounds = seeds.map((seed) => ({ seed, level: resolveLevel(config, seed) }));
  for (const [index, { inbox, outbox }] of config.examples.entries()) {
    if (config.testPlan) {
      expect(config.testPlan.expectedOutput([...inbox], { ...config.initialMemory }), `${config.id}, example ${index + 1}: expected output formula`).toEqual(outbox);
    }
  }
  const sources = referencePrograms[config.id];
  if (!sources?.length) throw new Error(`Missing reference programs for ${config.id}`);
  const scores = sources.map((source, index) => {
    const context = `${config.id}, reference program ${index + 1}`;
    const parsed = parseProgramText(source, config.availableOps, config);
    if (!parsed.ok) throw new Error(`${context}: ${JSON.stringify(parsed.error)}`);

    const program: Program = {
      id: 'reference',
      levelId: config.id,
      instructions: parsed.instructions,
      updatedAt: 0,
    };
    for (const [exampleIndex, { inbox, outbox }] of config.examples.entries()) {
      const { error } = run(program, inbox, outbox, undefined, config);
      expect(error, `${context}, example ${exampleIndex + 1}`).toBeUndefined();
    }

    const results = rounds.map(({ seed, level }) => {
      const result = evaluate(program, level);
      expect(result.passed, `${context}, seed ${seed}: passed ${result.passedCases} of ${result.totalCases} test cases`).toBe(true);
      return result;
    });
    return {
      size: results[0].size,
      speed: Math.max(...results.map(({ speed }) => speed)),
      sizePassed: results.every(({ sizePassed }) => sizePassed),
      speedPassed: results.every(({ speedPassed }) => speedPassed),
    };
  });

  expect(scores, `${config.id}: no reference meets the ${config.challenge.size}-command limit`)
    .toContainEqual(expect.objectContaining({ sizePassed: true }));
  expect(scores, `${config.id}: no reference meets the ${config.challenge.speed}-step limit`)
    .toContainEqual(expect.objectContaining({ speedPassed: true }));
  return scores;
}

describe('localized level facts', () => {
  it('provides complete translations for selected algorithm and data-structure concepts', () => {
    for (const level of levels) {
      for (const fact of level.facts) {
        expect(fact.title.de.trim(), `${level.id} fact title in German`).not.toBe('');
        expect(fact.title.en.trim(), `${level.id} fact title in English`).not.toBe('');
        expect(fact.text.de.trim(), `${level.id} fact text in German`).not.toBe('');
        expect(fact.text.en.trim(), `${level.id} fact text in English`).not.toBe('');
      }
    }
    expect(levels.find(({ id }) => id === '02-the-recurring-file')?.facts).toEqual([]);
    for (const { levelId, language, title } of editorial.factTitles) {
      const fact = levels.find(({ id }) => id === levelId)?.facts[0];
      expect(language === 'de' ? fact?.title.de : fact?.title.en, levelId).toBe(title);
    }
  });

  it('allows levels without a standalone fact and rejects incomplete translations', () => {
    const level = levels.find(({ id }) => id === '01-the-intake-switch');
    if (!level) throw new Error('Missing input level');
    expect(validateLevel({ ...level, facts: [] })).toBe(true);
    expect(validateLevel({ ...level, facts: [{ title: { de: 'Sample title' }, text: { de: 'Text', en: 'Text' } }] })).toBe(false);
    expect(validateLevel({ ...level, facts: [{ title: { de: 'Sample title', en: 'Title' }, text: { de: ' ', en: 'Text' } }] })).toBe(false);
  });
});

describe('approved solution hints', () => {
  it.each(Object.entries(editorial.approvedHints))('adds the approved hint for %s', (id, expectedText) => {
    const level = levels.find(({ id: levelId }) => levelId === id);
    expect(level?.additionalHints?.some(({ de }) => de.includes(expectedText)), id).toBe(true);
  });
});

describe('level bonus goals', () => {
  it('scores at least two fixed workload lengths in assignments with variable input length', () => {
    const singleLengthBenchmarks = levels.filter(({ testPlan }) => {
      if (!testPlan) return false;
      const generatedLengths = new Set([testPlan.visibleLength, ...testPlan.hiddenLengths]);
      const benchmarkLengths = new Set(testPlan.benchmarkInputs.map((input) => input.length));
      return generatedLengths.size > 1 && benchmarkLengths.size < 2;
    });

    expect(singleLengthBenchmarks.map(({ id }) => id)).toEqual([]);
  });

  it('has a reference catalog entry for every level', () => {
    expect(Object.keys(referencePrograms).sort()).toEqual(levels.map(({ id }) => id).sort());
  });

  it('round-trips the run-length cases through both assignments', () => {
    const encoding = levels.find(({ id }) => id === '53-room-in-the-register');
    const decoding = levels.find(({ id }) => id === '52-full-version-on-request');
    if (!encoding?.testPlan || !decoding?.testPlan) throw new Error('Missing run-length assignments');

    const encode = encoding.testPlan.expectedOutput;
    const decode = decoding.testPlan.expectedOutput;
    for (const seed of [0, 123, 456]) {
      for (const { input } of resolveLevel(encoding, seed).testCases) {
        expect(decode(encode(input, {}), {})).toEqual(input);
      }
      for (const { input } of resolveLevel(decoding, seed).testCases) {
        expect(encode(decode(input, {}), {})).toEqual(input);
      }
    }
  });

  it('sets both stamp-order goals to the eight-command, eight-step reference', () => {
    const config = levels.find(({ id }) => id === '03-stamp-order');
    if (!config) throw new Error('Missing level 3 stamp order');

    expect(config.examples[0].outbox).toEqual(['P', 'O', 'S', 'T']);
    expect(resolveLevel(config, 0).testCases[0].expectedOutput).toEqual(['P', 'O', 'S', 'T']);
    expect(config.challenge).toMatchObject({ size: 8, speed: 8 });
    const reference = getFastestReference(config);
    expect(reference?.instructions).toHaveLength(config.challenge.size);
    expect(reference?.steps).toBe(config.challenge.speed);
  });

  it('explains how the running account balance is updated and reported', () => {
    const config = levels.find(({ id }) => id === '23-negative-balance-report');
    if (!config?.testPlan) throw new Error('Missing negative balance level');

    expect(config.translations.de.description).toContain(editorial.balanceCredits);
    expect(config.translations.de.objective).toContain(editorial.balanceStart);
    expect(config.translations.en?.description).toContain('credits');
    expect(config.translations.en?.objective).toContain('Start with a balance of 0');
    expect(config.testPlan.expectedOutput([3, -5, 2, -1, 2], {})).toEqual([-2, -1]);
    expect(config.testPlan.expectedOutput([3, 0, -3, 1], {})).toEqual([]);
  });

  it.each(Object.entries(levelFiles))('%s has a reference for each goal', (file, config) => {
    if (!validateLevel(config)) throw new Error(`Invalid level configuration: ${file}`);
    if (config.testPlan) {
      const source = JSON.parse(levelSources[file]);
      expect(source.testPlan.expectedOutput, 'Inline formula in the level JSON').toBeTypeOf('string');
      expect(config.testPlan.expectedOutput, 'Compiled formula used by the game').toBeTypeOf('function');
    }
    const scores = verifyReferencePrograms(config);
    const shortestReference = Math.min(...scores.map(({ size }) => size));
    expect(config.challenge.size, `${config.id}: size goal ${config.challenge.size} -> ${shortestReference}`).toBe(shortestReference);
    const fastestReference = Math.min(...scores.map(({ speed }) => speed));
    expect(config.challenge.speed, `${config.id}: speed goal ${config.challenge.speed} -> ${fastestReference}`).toBe(fastestReference);
  });

  it('accepts different programs for the command and step limits', () => {
    const config = levelFiles['./levels/05-one-chair-two-receipts.json'];
    if (!validateLevel(config)) throw new Error('Invalid accounting level');

    expect(verifyReferencePrograms({ ...config, challenge: { size: 6, speed: 20 } })).toMatchObject([
      { sizePassed: true, speedPassed: false },
      { sizePassed: false, speedPassed: true },
    ]);
  });

  it('rewards the short adjustment entries program and lets a longer program improve the score', () => {
    const config = levels.find(({ id }) => id === '11-adjustment-entries');
    if (!config) throw new Error('Missing adjustment entries level');
    expect(verifyReferencePrograms(config)).toMatchObject([
      { sizePassed: true, speedPassed: false },
      { sizePassed: false, speedPassed: true },
    ]);
  });

  it('sums the short and long letter distance workloads across changing correctness rounds', () => {
    const config = levels.find(({ id }) => id === '17-letter-distance');
    if (!config) throw new Error('Missing letter distance level');
    const parsed = parseProgramText(referencePrograms[config.id][0], config.availableOps, config);
    if (!parsed.ok) throw new Error(parsed.error.code);
    const program: Program = { id: 'benchmark', levelId: config.id, instructions: parsed.instructions, updatedAt: 0 };

    for (const seed of [123, 456]) {
      const level = resolveLevel(config, seed);
      const result = evaluate(program, level);

      expect(level.testCases.filter(({ benchmark }) => benchmark).map(({ input, expectedOutput }) => [input, expectedOutput])).toEqual([
        [['D', 'B', 'A', 'Z'], [-2, 'D', 25, 'A']],
        [['Z', 'A', 'M', 'M', 'B', 'D', 'Q', 'N'], [-25, 'Z', 0, 'M', 2, 'B', -3, 'Q']],
      ]);
      expect(level.testCases.filter(({ benchmark }) => benchmark === false).map(({ input }) => input.length))
        .toEqual([4, 2, 6, 8, 10, 2]);
      expect(result.runs.filter((_, index) => level.testCases[index].benchmark).map(({ state }) => state.steps)).toEqual([17, 33]);
      expect(result).toMatchObject({ passed: true, speed: 50, speedPassed: false });
    }
  });

  it.each([
    ['10-two-rates', [4, -2, 0, 1], [7, 2, 1, -4, 3, -2, 4, -1], 82, false],
    ['34-channel-codes', [2, 0, 3, 1], [2, 'R', 0, 'K', 3, 'V', 1, 'M'], 62, false],
    ['35-stock-entries', [1, 2, 3, 1, 1, 3], [12, 31, 15], 51, false],
    ['36-stamp-ring', [3, 3, 2, 1], ['R', 'K', 'M', 'M'], 88, true],
  ] as const)('measures the reference workload for %s with %j', (id, input, expectedOutput, speed, speedPassed) => {
    const config = levels.find((level) => level.id === id);
    if (!config) throw new Error(`Missing level: ${id}`);
    const parsed = parseProgramText(referencePrograms[id][0], config.availableOps, config);
    if (!parsed.ok) throw new Error(parsed.error.code);
    const program: Program = { id: 'benchmark', levelId: id, instructions: parsed.instructions, updatedAt: 0 };
    const level = resolveLevel(config, 0);
    expect(level.testCases.find(({ benchmark, input: values }) => benchmark && JSON.stringify(values) === JSON.stringify(input)))
      .toEqual({ input, expectedOutput, benchmark: true, hidden: true });
    expect(evaluate(program, level)).toMatchObject({ passed: true, sizePassed: true, speedPassed, speed });
  });
});
