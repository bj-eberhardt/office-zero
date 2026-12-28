import { describe, expect, it } from 'vitest';
import { createInitialState, evaluate, run, step } from './interpreter';
import type { LevelDefinition, Program } from './types';

const program = (instructions: Program['instructions']): Program => ({ id: 'test', levelId: 'test', instructions, updatedAt: 0 });
const input = (id: string) => ({ id, op: 'input' as const });
const output = (id: string) => ({ id, op: 'output' as const });

describe('Office Zero interpreter', () => {
  it('checks remaining input and output after jumping to the end', () => {
    const workflow = program([{ id: 'skip', op: 'jump', operand: '@end' }, input('unused')]);

    expect(run(workflow, [], []).state).toMatchObject({ status: 'completed', steps: 1 });
    expect(run(workflow, [1], []).error?.code).toBe('program-ended-early');
    expect(run(workflow, [], [1]).error?.code).toBe('wrong-output');
  });

  it('finishes a conditional jump to the end in the same step', () => {
    const workflow = program([{ id: 'exit', op: 'jumpEmpty', operand: '@end' }, input('unused')]);

    const result = step(workflow, createInitialState([]));

    expect(result.state).toMatchObject({ status: 'completed', pc: 2, steps: 1 });
    expect(result.events).toHaveLength(1);
  });

  const indirect = { mode: 'indirect', slot: 0 } as const;

  it.each([
    ['add', 7, -3, 4], ['sub', 3, 7, -4], ['sub', 'D', 'B', 2],
    ['mod', 10, 7, 3], ['mod', -1, 7, 6], ['mod', -14, 7, 0],
  ] as const)('reports operands and result for %s with %s and %s', (op, left, right, result) => {
    const instructions = program([input('a'), { id: 'memory', op, operand: indirect }]);
    const initial = createInitialState([left], { memorySlots: [0, 2], initialMemory: { 0: 2, 2: right }, allowIndirect: true });
    const pickedUp = step(instructions, initial);

    const calculation = step(instructions, pickedUp.state);

    expect(calculation.events.slice(1)).toEqual([
      { type: 'memoryAddressResolved', source: 0, target: 2 },
      { type: 'workerMoved', target: 'memory-2' },
      { type: 'arithmeticPerformed', operation: op, address: 2, left: pickedUp.state.hands, right: initial.memory[2], result: { kind: 'number', value: result } },
    ]);
    expect(calculation.state.hands?.value).toBe(result);
    expect(calculation.state.memory).toEqual(initial.memory);
    expect(calculation.state.steps).toBe(2);
  });

  it.each([0, -7, 'A'] as const)('rejects %s as a divisor without performing arithmetic', (divisor) => {
    const instructions = program([input('a'), { id: 'b', op: 'mod', operand: 0 }]);
    const result = run(instructions, [10], [], undefined, { initialMemory: { 0: divisor } });
    expect(result.error?.code).toBe('invalid-divisor');
    expect(result.state.hands?.value).toBe(10);
    expect(result.events).not.toContainEqual(expect.objectContaining({ type: 'arithmeticPerformed' }));
  });

  it('lets an empty-belt jump branch with empty hands and preserves a held letter', () => {
    const instructions = program([
      { id: 'check', op: 'jumpEmpty', operand: 'report' },
      input('read'),
      { id: 'check-again', op: 'jumpEmpty', operand: 'emit' },
      output('more'),
      { id: 'loop', op: 'jump', operand: 'check' },
      output('emit'),
      { id: 'report', op: 'load', operand: 0 },
      output('end'),
    ]);
    const setup = { initialMemory: { 0: 0 } };
    expect(run(instructions, [], [0], undefined, setup).error).toBeUndefined();
    expect(run(instructions, ['A', 'B'], ['A', 'B', 0], undefined, setup).error).toBeUndefined();
  });

  it.each([
    ['load', 8, 8, 8], ['store', 8, 3, 3], ['add', 8, 11, 8], ['sub', 8, -5, 8],
    ['bumpUp', 8, 9, 9], ['bumpDown', 8, 7, 7],
  ] as const)('resolves %s through the current pointer in one instruction', (op, stored, held, finalValue) => {
    const setup = { memorySlots: [0, 2], initialMemory: { 0: 2, 2: stored }, allowIndirect: true };
    const instructions = program([input('a'), { id: 'memory', op, operand: indirect }]);
    const pickedUp = step(instructions, createInitialState([3], setup));
    const result = step(instructions, pickedUp.state);
    expect(result.error).toBeUndefined();
    expect(result.state.steps).toBe(2);
    expect(result.state.hands?.value).toBe(held);
    expect(result.state.memory[2]?.value).toBe(finalValue);
    expect(result.events).toContainEqual({ type: 'memoryAddressResolved', source: 0, target: 2 });
  });

  it.each([['bumpUp', 1], ['bumpDown', -1]] as const)('moves to the resolved slot before %s', (op, delta) => {
    const instructions = program([{ id: 'change', op, operand: indirect }]);
    const initial = createInitialState([], { memorySlots: [0, 2], initialMemory: { 0: 2, 2: 8 }, allowIndirect: true });
    const result = step(instructions, initial);
    const value = { kind: 'number', value: 8 + delta };
    expect(result.events.slice(1)).toEqual([
      { type: 'memoryAddressResolved', source: 0, target: 2 },
      { type: 'workerMoved', target: 'memory-2' },
      { type: 'valueStored', address: 2, value, delta },
      { type: 'handsChanged', value },
    ]);
    expect(result.state.steps).toBe(1);
  });

  it.each([undefined, 'A', -1, 3] as const)('reports an invalid pointer containing %s', (pointer) => {
    const instructions = program([{ id: 'load', op: 'load', operand: indirect }]);
    const setup = { memorySlots: [0, 2], allowIndirect: true, initialMemory: pointer === undefined ? {} : { 0: pointer } };
    const initial = createInitialState([], setup);
    const result = step(instructions, initial);
    expect(result.error?.code).toBe('invalid-indirect-address');
    expect(result.state.memory).toEqual(initial.memory);
  });

  it('outputs letters from prefilled memory and compares letters without modifying memory', () => {
    const instructions = program([
      { id: 'a', op: 'load', operand: indirect }, output('b'), input('c'),
      { id: 'd', op: 'sub', operand: indirect }, output('e'),
    ]);
    const setup = { memorySlots: [0, 2], initialMemory: { 0: 2, 2: 'C' }, allowIndirect: true };
    const result = run(instructions, ['A'], ['C', -2], undefined, setup);
    expect(result.error).toBeUndefined();
    expect(result.state.output).toEqual(['C', -2]);
    expect(result.state.memory[2]?.value).toBe('C');
  });

  it('isolates starting memory between runs and treats a self-pointer as one lookup', () => {
    const setup = { memorySlots: [0], initialMemory: { 0: 0 }, allowIndirect: true };
    const write = program([input('a'), { id: 'b', op: 'store', operand: indirect }]);
    const read = program([{ id: 'a', op: 'load', operand: indirect }, output('b')]);
    expect(run(write, ['Z'], [], undefined, setup).state.memory[0]?.value).toBe('Z');
    expect(run(read, [], [0], undefined, setup).error).toBeUndefined();
    expect(run(read, [], [0], undefined, { ...setup, allowIndirect: false }).error?.code).toBe('invalid-operand');
    expect(run(read, [], [], undefined, { ...setup, memorySlots: [0, 2], initialMemory: { 0: 2 } }).error?.code).toBe('empty-memory');
  });

  it.each([['sub', 1], ['add', 'A'], ['bumpUp', 'A'], ['bumpDown', 'A']] as const)(
    'reports a type error for %s on an unsupported value',
    (op, stored) => {
      const instructions = program([input('a'), { id: 'b', op, operand: 0 }]);
      const result = run(instructions, ['B'], [], undefined, { initialMemory: { 0: stored } });
      expect(result.error?.code).toBe('invalid-value-type');
      expect(result.events.map(({ type }) => type)).not.toContain('arithmeticPerformed');
      expect(result.events).not.toContainEqual(expect.objectContaining({ type: 'workerMoved', target: 'memory-0' }));
      expect(result.events.map(({ type }) => type)).not.toContain('valueStored');
    },
  );

  it.each(['jumpZero', 'jumpNegative'] as const)('lets a letter fall through %s', (op) => {
    const instructions = program([input('a'), { id: 'b', op, operand: 'a' }, output('c')]);
    expect(run(instructions, ['A'], ['A']).error).toBeUndefined();
  });
  it('moves every input value to output', () => {
    const result = run(program([input('a'), output('b'), { id: 'c', op: 'jump', operand: 'a' }]), [2, 4], [2, 4]);
    expect(result.error).toBeUndefined();
    expect(result.state.output).toEqual([2, 4]);
  });

  it('handles three visible input packages in sequence', () => {
    const result = run(program([
      input('a'), output('b'), input('c'), output('d'), input('e'), output('f')
    ]), [3, 7, -2], [3, 7, -2]);
    expect(result.error).toBeUndefined();
    expect(result.state.output).toEqual([3, 7, -2]);
  });

  it('stores and loads a value', () => {
    const result = run(program([input('a'), { id: 'b', op: 'store', operand: 0 }, input('c'), output('d'), { id: 'e', op: 'load', operand: 0 }, output('f')]), [9, 3], [3, 9]);
    expect(result.error).toBeUndefined();
  });

  it('copies a held package into memory while the worker keeps holding it', () => {
    const instructions = program([input('a'), { id: 'b', op: 'store', operand: 0 }]);
    const pickedUp = step(instructions, createInitialState([9]));
    const stored = step(instructions, pickedUp.state);
    expect(stored.state.hands).toEqual({ kind: 'number', value: 9 });
    expect(stored.state.memory[0]).toEqual(stored.state.hands);
  });

  it('reports incorrect output', () => {
    const result = run(program([input('a'), output('b')]), [1], [2]);
    expect(result.error?.code).toBe('wrong-output');
  });

  it('fails on the first empty OUTPUT without moving or delivering anything for that instruction', () => {
    const result = run(program([input('a'), output('b'), output('c'), input('d')]), [9], [9]);
    expect(result.error).toMatchObject({ code: 'empty-output', instructionIndex: 2 });
    expect(result.state.output).toEqual([9]);
    expect(result.state.inboxIndex).toBe(1);
    expect(result.events.slice(-2).map(({ type }) => type)).toEqual(['instructionExecuted', 'programFailed']);
  });

  it('evaluates visible and hidden cases', () => {
    const level: LevelDefinition = {
      id: 'test', order: 1, translations: { de: { title: 'Test', department: 'Test', description: 'Test', objective: 'Test' } },
      facts: [],
      availableOps: ['input', 'output'], unlocks: [], memorySlots: [], challenge: { size: 2, speed: 4 }, environment: 'mailroom',
      testCases: [{ input: [1], expectedOutput: [1], hidden: false }, { input: [2], expectedOutput: [2], hidden: true }]
    };
    const result = evaluate(program([input('a'), output('b')]), level);
    expect(result.passed).toBe(true);
    expect(result.passedCases).toBe(2);
  });
});
