import { describe, expect, it } from 'vitest';
import { getLevel } from './levels';
import { getWalkthroughInstruction } from './walkthroughExercise';

const stampOrder = getLevel('03-stamp-order');

describe('walkthrough exercise', () => {
  it('uses INPUT when there is an incoming value, even if another command precedes it', () => {
    expect(getWalkthroughInstruction({
      ...stampOrder,
      availableOps: ['load', 'input'],
      testCases: [{ ...stampOrder.testCases[0], input: [3] }],
    })).toMatchObject({ op: 'input' });
  });

  it('skips commands that fail and uses the first valid memory address', () => {
    expect(getWalkthroughInstruction({
      ...stampOrder,
      availableOps: ['output', 'bumpUp', 'load'],
      initialMemory: { 1: 'P', 2: 6 },
    })).toEqual({ op: 'bumpUp', operand: 2 });
  });

  it('can select a jump as the first executable command with an empty input belt', () => {
    expect(getWalkthroughInstruction({
      ...stampOrder,
      availableOps: ['input', 'store', 'jump', 'load'],
    })).toMatchObject({ op: 'jump' });
  });

  it('leaves the exercise optional when no command can run from the start state', () => {
    expect(getWalkthroughInstruction({
      ...stampOrder,
      availableOps: ['output', 'load'],
      initialMemory: {},
    })).toBeUndefined();
  });
});
