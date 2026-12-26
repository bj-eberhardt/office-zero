import { describe, expect, it } from 'vitest';
import { run } from '#lib/core/interpreter';
import type { OpCode, Program } from '#lib/core/types';
import { getLevel } from './levels';
import { firstFailure } from './runFeedback';
import expected from '../../../tests/fixtures/translation-expectations.json';

function program(levelId: string, ops: OpCode[]): Program {
  return {
    id: 'test', levelId, updatedAt: 0,
    instructions: ops.map((op, index) => ({ id: String(index), op, operand: op === 'load' ? 0 : undefined })),
  };
}

describe('level feedback', () => {
  it.each(['de', 'en'] as const)('formats remaining packages and missing output in %s', (language) => {
    const level = getLevel('01-the-intake-switch');
    level.testCases = [{ input: [0, 1], expectedOutput: [0, 1], hidden: false }];
    const [test] = level.testCases;

    const oneRemaining = run(program(level.id, ['input', 'output']), test.input, test.expectedOutput);
    const manyRemaining = run(program(level.id, []), test.input, test.expectedOutput);
    const missingOutput = run(program(level.id, ['input', 'input']), test.input, test.expectedOutput);

    expect(firstFailure(language, level, [oneRemaining])?.detail).toBe(expected[language].oneRemaining);
    expect(firstFailure(language, level, [manyRemaining])?.detail).toBe(expected[language].manyRemaining);
    expect(firstFailure(language, level, [missingOutput])?.detail).toBe(expected[language].missingOutput);
  });

  it.each(['de', 'en'] as const)('uses the singular input count for a one-package test in %s', (language) => {
    const level = getLevel('01-the-intake-switch');
    level.testCases = [{ input: [0], expectedOutput: [0], hidden: false }];

    const [test] = level.testCases;
    const result = run(program(level.id, []), test.input, test.expectedOutput);

    expect(firstFailure(language, level, [result])?.detail).toBe(expected[language].singleInput);
  });

  it('explains the hidden run and uses the translated loop hint only for that test scope', () => {
    const level = getLevel('02-the-recurring-file', 123);
    const unrolled = program(level.id, ['input', 'output', 'input', 'output', 'input', 'output']);
    const results = level.testCases.map((test) => run(unrolled, test.input, test.expectedOutput));
    for (const language of ['de', 'en'] as const) {
      expect(firstFailure(language, level, results)).toMatchObject({
        reasonId: 'feedback.variableInputLength',
        scope: 'hidden',
        visibleCount: 3,
        inputCount: 4,
        processedCount: 3,
        exampleLengths: [1, 2, 3, 4],
        hintId: 'levels.loop.repeatUntilEmpty',
        hint: level.feedback?.hints[0].text[language],
      });
    }

    const visible = level.testCases[0];
    const tooShort = run(program(level.id, ['input', 'output']), visible.input, visible.expectedOutput);
    expect(firstFailure('de', level, [tooShort])).toMatchObject({
      reasonId: 'feedback.program-ended-early',
      scope: 'visible',
      hintId: undefined,
    });
  });

  it('uses the archive hint for a read from an empty slot', () => {
    const level = getLevel('04-the-interim-archive');
    const visible = level.testCases[0];
    const result = run(program(level.id, ['load']), visible.input, visible.expectedOutput);
    for (const language of ['de', 'en'] as const) {
      expect(firstFailure(language, level, [result])).toMatchObject({
        reasonId: 'feedback.empty-memory',
        hintId: 'levels.archive.storeBeforeLoad',
        hint: level.feedback?.hints[0].text[language],
      });
    }
  });

  it('uses the German hint when English is missing', () => {
    const level = getLevel('04-the-interim-archive');
    const [hint] = level.feedback?.hints ?? [];
    expect(hint).toBeDefined();
    const visible = level.testCases[0];
    const result = run(program(level.id, ['load']), visible.input, visible.expectedOutput);
    const germanOnly = { ...level, feedback: { hints: [{ ...hint, text: { de: hint.text.de } }] } };

    expect(firstFailure('en', germanOnly, [result])).toMatchObject({
      reasonId: 'feedback.empty-memory',
      hintId: hint.id,
      hint: hint.text.de,
    });
  });

  it('explains that hidden batch tests include empty batches', () => {
    const level = getLevel('20-batch-closeout', 123);
    const edgeIndex = level.testCases.findIndex(({ input }) => input.length === 2 && input.every((value) => value === 0));
    expect(edgeIndex).toBeGreaterThan(0);

    const completed = run(program(level.id, []), [], []);
    const failing = run(program(level.id, ['input', 'output', 'input', 'output']), [0, 0], []);
    const results = Array.from({ length: level.testCases.length }, () => completed);
    results[edgeIndex] = failing;
    expect(firstFailure('de', level, [failing, ...results.slice(1)])?.failedTestIndex).toBeUndefined();

    for (const language of ['de', 'en'] as const) {
      expect(firstFailure(language, level, results)).toMatchObject({
        reasonId: 'feedback.wrong-output',
        failedTestIndex: edgeIndex,
        scope: 'hidden',
        hintId: 'levels.batch-closeout.emptyBatches',
        hint: expected[language].batchHint,
      });
    }
  });
});
