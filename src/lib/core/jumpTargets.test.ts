import { describe, expect, it } from 'vitest';
import type { Instruction } from './types';
import { withJumpLabels } from './jumpTargets';

describe('jump labels', () => {
  it('assigns unique letters even if all jumps share an operand, then continues with aa', () => {
    const instructions: Instruction[] = Array.from({ length: 28 }, (_, index) => ({
      id: `jump-${index}`, op: 'jump', operand: 'target',
    }));
    const labels = withJumpLabels(instructions).map(({ jumpLabel }) => jumpLabel);
    expect(new Set(labels).size).toBe(28);
    expect(labels.slice(0, 3)).toEqual(['a', 'b', 'c']);
    expect(labels.slice(25)).toEqual(['z', 'aa', 'ab']);
  });

  it('preserves assigned labels during insertion and repairs duplicates from old data', () => {
    const existing: Instruction[] = [
      { id: 'first', op: 'jump', operand: 'target', jumpLabel: 'a' },
      { id: 'second', op: 'jumpZero', operand: 'target', jumpLabel: 'b' },
    ];
    const inserted = withJumpLabels([{ id: 'new', op: 'jumpNegative', operand: 'target' }, ...existing]);
    expect(inserted.map(({ jumpLabel }) => jumpLabel)).toEqual(['c', 'a', 'b']);
    const duplicate = withJumpLabels([...existing, { id: 'old', op: 'jump', operand: 'target', jumpLabel: 'a' }]);
    expect(duplicate.map(({ jumpLabel }) => jumpLabel)).toEqual(['a', 'b', 'c']);
    expect(duplicate.every(({ operand }) => operand === 'target')).toBe(true);
  });
});
