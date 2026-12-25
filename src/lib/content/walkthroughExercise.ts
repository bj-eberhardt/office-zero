import { createInitialState, step } from '#lib/core/interpreter';
import { isJump } from '#lib/core/jumpTargets';
import { needsMemoryOperand } from '#lib/core/types';
import type { Instruction, LevelDefinition, Program } from '#lib/core/types';

export type WalkthroughInstruction = Pick<Instruction, 'op' | 'operand'>;

export function getWalkthroughInstruction(level: LevelDefinition): WalkthroughInstruction | undefined {
  const { input } = level.testCases[0];
  if (input.length && level.availableOps.includes('input')) return { op: 'input' };

  const initialState = createInitialState(input, level);
  for (const op of level.availableOps) {
    if (op === 'input') continue;
    const operands = needsMemoryOperand(op) ? level.memorySlots : [undefined];
    for (const operand of operands) {
      const id = 'walkthrough-instruction';
      const program: Program = {
        id: 'walkthrough', levelId: level.id, updatedAt: 0,
        instructions: [{ id, op, operand: isJump(op) ? id : operand }],
      };
      if (!step(program, initialState).error) return { op, operand };
    }
  }
}
