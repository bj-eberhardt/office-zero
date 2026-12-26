import { describe, expect, it } from 'vitest';
import { parseProgramText } from '#lib/core/programText';
import { evaluate } from '#lib/core/interpreter';
import type { OpCode, Program } from '#lib/core/types';
import { levels } from './levels';
import { resolveLevel, withVisibleTest } from './rounds';

function program(levelId: string, ops: OpCode[]): Program {
  return {
    id: 'test', levelId, updatedAt: 0,
    instructions: ops.map((op, index) => ({ id: String(index), op, operand: op === 'jump' ? 'a' : undefined })),
  };
}

describe('seeded package rounds', () => {
  it('keeps the previous input and benchmark scores when practicing an additional test', () => {
    const level = resolveLevel(levels[1], 123);
    const [original, additional] = level.testCases;
    const practice = withVisibleTest(level, 1);
    expect(practice.testCases[0]).toEqual({ ...additional, hidden: false });
    expect(practice.testCases[1]).toEqual({ ...original, hidden: true });
    expect(practice.testCases.slice(2)).toEqual(level.testCases.slice(2));
    expect(original.hidden).toBe(false);
    expect(additional.hidden).toBe(true);

    const unrolled = program(level.id, ['input', 'output', 'input', 'output', 'input', 'output']);
    const before = evaluate(unrolled, level);
    const after = evaluate(unrolled, practice);
    expect(after.runs[0]).toEqual(before.runs[1]);
    expect(after.runs[1]).toEqual(before.runs[0]);
    expect(after.passedCases).toBe(before.passedCases);
    expect(after.speed).toBe(before.speed);
  });

  it('keeps the adjustment entry speed score fixed when the visible workload takes different branches', () => {
    const config = levels.find(({ id }) => id === '11-adjustment-entries');
    if (!config) throw new Error('Missing adjustment entries level');
    const source = 'a:\nINPUT\nJUMP NEGATIVE b\nc:\nOUTPUT\nJUMP a\nb:\nSTORE 0\nADD 0\nJUMP c';
    const parsed = parseProgramText(source, config.availableOps, config);
    if (!parsed.ok) throw new Error('Invalid adjustment entries solution');
    const solution = { id: 'adjustment-entries', levelId: config.id, instructions: parsed.instructions, updatedAt: 0 };

    const results = [1788458156, 1218333801].map((seed) => evaluate(solution, resolveLevel(config, seed)));

    expect(results.map((result) => result.runs[0].state.steps)).toEqual([24, 30]);
    for (const result of results) {
      expect(result).toMatchObject({ passed: true, speed: 61, speedPassed: false });
    }
  });

  it('resolves repeatable unique inputs and ordered outputs for both introductory levels', () => {
    for (const config of levels.slice(0, 2)) {
      const { testCases } = resolveLevel(config, 123);
      expect(resolveLevel(config, 123).testCases).toEqual(testCases);
      expect(resolveLevel(config, 456).testCases[0].input).not.toEqual(testCases[0].input);
      expect(testCases[0]).toMatchObject({ hidden: false });
      expect(testCases[0].input).toHaveLength(3);
      for (const testCase of testCases) {
        expect(new Set(testCase.input).size).toBe(testCase.input.length);
        expect(testCase.input.every((value) => typeof value === 'number' && Number.isInteger(value) && value >= -9 && value <= 9)).toBe(true);
        expect(testCase.expectedOutput).toEqual(testCase.input);
      }
    }
  });

  it('accepts three pairs in level one and requires iteration in level two', () => {
    const first = resolveLevel(levels[0], 123);
    const second = resolveLevel(levels[1], 123);
    const pairs = ['input', 'output', 'input', 'output', 'input', 'output'] as const;
    expect(evaluate(program(first.id, [...pairs]), first)).toMatchObject({ passed: true, speed: 12, speedPassed: true });

    expect(second.testCases.map(({ input }) => input.length)).toEqual([3, 4, 1, 2, 5, 6, 7, 8, 13, 3, 4]);
    const unrolled = evaluate(program(second.id, [...pairs]), second);
    expect(unrolled.speedPassed).toBe(false);
    expect(unrolled.runs[1].error?.code).toBe('program-ended-early');
    expect(unrolled.runs[1].state.inboxIndex).toBe(3);
    expect(evaluate(program(second.id, ['input', 'output', 'jump']), second)).toMatchObject({ passed: true, speed: 23, speedPassed: false });
  });

  it('generates four inputs and calculates the two pair sums for all accounting cases', () => {
    const config = levels.find(({ id }) => id === '05-one-chair-two-receipts');
    if (!config) throw new Error('Missing accounting level');

    const firstRound = resolveLevel(config, 123).testCases;
    const secondRound = resolveLevel(config, 456).testCases;

    expect(resolveLevel(config, 123).testCases).toEqual(firstRound);
    expect(secondRound[0].input).not.toEqual(firstRound[0].input);
    for (const cases of [firstRound, secondRound]) {
      expect(cases.map(({ hidden, benchmark }) => ({ hidden, benchmark }))).toEqual([
        { hidden: false, benchmark: false },
        { hidden: true, benchmark: false },
        { hidden: true, benchmark: true },
        { hidden: true, benchmark: true },
      ]);
      for (const { input, expectedOutput } of cases) {
        expect(input).toHaveLength(4);
        if (!input.every((value) => typeof value === 'number')) throw new Error('Expected numeric accounting inputs');
        expect(input.every((value) => Number.isInteger(value) && value >= 1 && value <= 9)).toBe(true);
        const [first, second, third, fourth] = input;
        expect(expectedOutput).toEqual([first + second, third + fourth]);
      }
    }
  });

  it('generates only positive prices for the triple-pricing assignment', () => {
    const config = levels.find(({ id }) => id === '06-triple-pricing');
    if (!config) throw new Error('Missing triple-pricing level');

    for (const { input, expectedOutput } of resolveLevel(config, 123).testCases) {
      const prices = input.map((value) => {
        if (typeof value !== 'number') throw new Error('Expected numeric prices');
        expect(value).toBeGreaterThan(0);
        return value;
      });
      expect(expectedOutput).toEqual(prices.flatMap((value) => [value, value * 3]));
    }
  });

  it('generates only positive quantities for the four- and eight-pack coffee assignment', () => {
    const config = levels.find(({ id }) => id === '07-four-and-eight');
    if (!config) throw new Error('Missing coffee shipment level');

    for (const { input, expectedOutput } of resolveLevel(config, 123).testCases) {
      const quantities = input.map((value) => {
        if (typeof value !== 'number') throw new Error('Expected numeric coffee quantities');
        expect(value).toBeGreaterThan(0);
        return value;
      });
      expect(expectedOutput).toEqual(quantities.flatMap((value) => [value * 4, value * 8]));
    }
  });

  it('generates only positive amounts for the double-advance assignment', () => {
    const config = levels.find(({ id }) => id === '09-double-advance');
    if (!config) throw new Error('Missing double-advance level');

    for (const { input, expectedOutput } of resolveLevel(config, 123).testCases) {
      const amounts = input.map((value) => {
        if (typeof value !== 'number') throw new Error('Expected numeric advance amounts');
        expect(value).toBeGreaterThan(0);
        return value;
      });
      expect(expectedOutput).toEqual(Array.from(
        { length: amounts.length / 2 },
        (_, pair) => amounts[2 * pair] * 2 - amounts[2 * pair + 1],
      ));
    }
  });

  it('uses only nonnegative readings in the middle reading assignment', () => {
    const config = levels.find(({ id }) => id === '29-the-middle-reading');
    if (!config) throw new Error('Missing middle reading level');

    const generatedReadings = [0, 123, 456].flatMap((seed) =>
      resolveLevel(config, seed).testCases.flatMap(({ input }) => input),
    );
    const exampleReadings = config.examples.flatMap(({ inbox }) => inbox);

    expect(generatedReadings.every((value) => typeof value === 'number' && value >= 0)).toBe(true);
    expect(exampleReadings.every((value) => typeof value === 'number' && value >= 0)).toBe(true);
    expect(exampleReadings).toContain(0);
  });

  it('generates distinct archive packages and expects them in reverse order', () => {
    const config = levels.find(({ id }) => id === '04-the-interim-archive');
    if (!config) throw new Error('Missing archive level');
    const first = resolveLevel(config, 123).testCases;
    const second = resolveLevel(config, 456).testCases;

    expect(second[0].input).not.toEqual(first[0].input);
    for (const { input, expectedOutput } of [...first, ...second]) {
      expect(input).toHaveLength(2);
      expect(new Set(input).size).toBe(2);
      expect(expectedOutput).toEqual([input[1], input[0]]);
    }
  });

  it('tests the zero filter with variable input lengths and benchmarks five-package runs', () => {
    const config = levels.find(({ id }) => id === '08-the-zero-point');
    if (!config) throw new Error('Missing zero filter level');
    const first = resolveLevel(config, 123).testCases;
    const second = resolveLevel(config, 456).testCases;

    expect(second[0].input).not.toEqual(first[0].input);
    for (const cases of [first, second]) {
      expect(cases.map(({ input }) => input.length)).toEqual([5, 5, 6, 7, 5, 7]);
      expect(cases.map(({ hidden, benchmark }) => ({ hidden, benchmark }))).toEqual([
        { hidden: false, benchmark: false },
        { hidden: true, benchmark: false },
        { hidden: true, benchmark: false },
        { hidden: true, benchmark: false },
        { hidden: true, benchmark: true },
        { hidden: true, benchmark: true },
      ]);
      for (const { input, expectedOutput } of cases) {
        expect(input.filter((value) => value === 0)).toHaveLength(2);
        expect(expectedOutput).toEqual(input.filter((value) => value !== 0));
      }
    }
  });

  it('ends every generated batch round with a delimiter, including after a reroll', () => {
    const config = levels.find(({ id }) => id === '21-batch-ledger');
    if (!config) throw new Error('Missing batch totals level');

    const first = resolveLevel(config, 123).testCases;
    const second = resolveLevel(config, 456).testCases;
    expect(second[0].input).not.toEqual(first[0].input);
    for (const cases of [first, second]) {
      expect(cases).toContainEqual({
        input: [0, 0, 0, 0], expectedOutput: [0, 0, 0, 0, 0, 0, 0, 0], hidden: true, benchmark: false,
      });
      expect(cases.map(({ input }) => input.length)).toEqual([7, 4, 5, 9, 12, 4, 4, 7, 9]);
      for (const { input, expectedOutput } of cases) {
        expect(input.at(-1)).toBe(0);
        const batches = input.every(value => value === 0) ? 4 : 3;
        expect(input.filter((value) => value === 0)).toHaveLength(batches);
        expect(expectedOutput).toHaveLength(2 * batches);
      }
    }
  });

  it('always checks empty batches in the batch closeout level', () => {
    const config = levels.find(({ id }) => id === '20-batch-closeout');
    if (!config?.testPlan?.edgeInputs) throw new Error('Missing batch closeout edge cases');

    for (const seed of [0, 123, 456]) {
      const { testCases } = resolveLevel(config, seed);
      const emptyBatchCases = testCases.filter(({ input }) => input[0] === 0 && input.every((value) => value === 0));
      expect(emptyBatchCases.map(({ input, expectedOutput, hidden }) => ({ input, expectedOutput, hidden }))).toEqual([
        { input: [0, 0], expectedOutput: [], hidden: true },
      ]);
      expect(testCases).toHaveLength(1 + config.testPlan.hiddenLengths.length
        + config.testPlan.benchmarkInputs.length + config.testPlan.edgeInputs.length);
    }
  });
});
