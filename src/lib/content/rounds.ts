import { isPackageValue } from '#lib/core/types';
import type { LevelConfig, LevelDefinition, PackageValue, TestInput } from '#lib/core/types';

export function inputValues(input: TestInput) {
  return input.kind === 'choices' ? input.values
    : Array.from({ length: input.max - input.min + 1 }, (_, index) => input.min + index);
}

// Playback uses case zero. Keep the original round intact for scoring and replay.
export function withVisibleTest(level: LevelDefinition, index: number): LevelDefinition {
  const selected = level.testCases[index];
  if (!selected?.hidden) return level;
  const testCases = level.testCases.slice();
  testCases.splice(index, 1);
  testCases[0] = { ...testCases[0], hidden: true };
  testCases.unshift({ ...selected, hidden: false });
  return { ...level, testCases };
}

export function resolveLevel(config: LevelConfig, seed: number): LevelDefinition {
  if (!config.testPlan) return config;
  const { testPlan, ...level } = config;
  const { input: inputPlan, expectedOutput: expected } = testPlan;
  let state = seed >>> 0;
  function draw(count: number) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 0x100000000) * count);
  }

  function generate(length: number) {
    if (inputPlan.kind === 'generated') {
      const input = inputPlan.generate(length, draw);
      if (!Array.isArray(input) || input.length !== length || !input.every(isPackageValue)) {
        throw new Error(`Invalid generated input in level ${config.id}`);
      }
      return input;
    }
    const { unique, fixedValues = [], trailingValues = [] } = inputPlan;
    const fixed = new Set([...fixedValues, ...trailingValues]);
    const values = inputValues(inputPlan).filter((value) => !fixed.has(value));
    const pool = unique ? [...values] : values;
    const input = Array.from({ length: length - fixedValues.length - trailingValues.length }, () => {
      const index = draw(pool.length);
      return unique ? pool.splice(index, 1)[0] : pool[index];
    });
    for (const value of fixedValues) input.splice(draw(input.length + 1), 0, value);
    input.push(...trailingValues);
    return input;
  }

  function makeCase(input: PackageValue[], hidden: boolean, benchmark: boolean) {
    const expectedOutput = expected([...input], { ...config.initialMemory });
    if (!Array.isArray(expectedOutput) || !expectedOutput.every(isPackageValue)) {
      throw new Error(`Invalid expected output in level ${config.id}`);
    }
    return {
      input,
      expectedOutput,
      hidden,
      benchmark,
    };
  }
  const { benchmarkInputs = [], edgeInputs = [] } = testPlan;
  const testCases = [
    ...[testPlan.visibleLength, ...testPlan.hiddenLengths].map((length, index) =>
      makeCase(generate(length), index > 0, false)),
    ...edgeInputs.map((input) => makeCase(input, true, false)),
    ...benchmarkInputs.map((input) => makeCase(input, true, true)),
  ];
  return { ...level, testCases };
}
