import type { Instruction, OpCode } from './types';

export function isJump(op: OpCode): boolean {
  return op === 'jump' || op === 'jumpZero' || op === 'jumpNegative' || op === 'jumpEmpty';
}

function alphabeticLabel(ordinal: number): string {
  let label = '';
  while (ordinal > 0) {
    ordinal -= 1;
    label = String.fromCharCode(97 + (ordinal % 26)) + label;
    ordinal = Math.floor(ordinal / 26);
  }
  return label;
}

export function withJumpLabels(instructions: Instruction[]): Instruction[] {
  const owners = new Map<string, Instruction>();
  for (const instruction of instructions) {
    const label = instruction.jumpLabel;
    if (isJump(instruction.op) && label && /^[a-z]+$/.test(label) && !owners.has(label)) {
      owners.set(label, instruction);
    }
  }

  let ordinal = 1;
  return instructions.map((instruction) => {
    if (!isJump(instruction.op)) return instruction;
    if (instruction.jumpLabel && owners.get(instruction.jumpLabel) === instruction) return instruction;
    let label = alphabeticLabel(ordinal++);
    while (owners.has(label)) label = alphabeticLabel(ordinal++);
    owners.set(label, instruction);
    return { ...instruction, jumpLabel: label };
  });
}

export function jumpTargetIndex(instructions: Instruction[], operand: Instruction['operand']): number {
  if (typeof operand !== 'string') return -1;
  if (operand === 'a') return instructions.length ? 0 : -1;
  if (/^\d+$/.test(operand)) {
    const index = Number(operand);
    return index < instructions.length ? index : -1;
  }
  return instructions.findIndex(({ id }) => id === operand);
}
