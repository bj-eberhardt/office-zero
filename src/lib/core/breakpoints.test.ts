import { describe, expect, it } from 'vitest';
import { BreakpointGate, copyInstructions } from './breakpoints';

describe('breakpoints during playback', () => {
  it('lets a stopped instruction run once before stopping on a self jump again', () => {
    const gate = new BreakpointGate();
    const points = new Set(['jump']);

    const visits = [0, 1, 2].map(() => gate.stopBefore('jump', points));

    expect(visits).toEqual([true, false, true]);
  });

  it('honors the next breakpoint even if it immediately follows a stop', () => {
    const gate = new BreakpointGate();
    const points = new Set(['read', 'write']);
    gate.stopBefore('read', points);

    expect(gate.stopBefore('read', points)).toBe(false);
    expect(gate.stopBefore('write', points)).toBe(true);
  });

  it('checks the first instruction again after resetting a stop', () => {
    const gate = new BreakpointGate();
    const points = new Set(['read']);
    gate.stopBefore('read', points);

    gate.reset();

    expect(gate.stopBefore('read', points)).toBe(true);
  });
});

describe('loading a record into the editor', () => {
  it('gives commands fresh identities while preserving jumps and comment anchors', () => {
    const code = [
      { id: 'read', op: 'input' as const },
      { id: 'loop', op: 'jump' as const, operand: 'read', beforeCommentId: 'note' },
    ];

    const copy = copyInstructions(code, [{ id: 'note', text: 'Loop', beforeInstructionId: 'read' }]);

    expect(copy.instructions[0].id).not.toBe('read');
    expect(copy.instructions[1].id).not.toBe('loop');
    expect(copy.instructions[1].operand).toBe(copy.instructions[0].id);
    expect(copy.comments[0].beforeInstructionId).toBe(copy.instructions[0].id);
    expect(copy.instructions[1].beforeCommentId).toBe(copy.comments[0].id);
    expect(code[1].operand).toBe('read');
  });
});
