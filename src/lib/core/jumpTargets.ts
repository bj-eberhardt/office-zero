import type { Instruction, ProgramComment, OpCode } from './types';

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

export const programEnd = '@end';

export type ProgramLine = Instruction | ProgramComment;

export function programLines(instructions: Instruction[], comments: ProgramComment[]): ProgramLine[] {
  const groups = new Map<string | undefined, ProgramComment[]>();
  const ids = new Set(instructions.map(({ id }) => id));
  for (const comment of comments) {
    const id = comment.beforeInstructionId;
    const key = id && ids.has(id) ? id : undefined;
    const group = groups.get(key) ?? [];
    group.push(comment);
    groups.set(key, group);
  }
  const lines: ProgramLine[] = [];
  for (const instruction of instructions) {
    lines.push(...(groups.get(instruction.id) ?? []), instruction);
  }
  lines.push(...(groups.get(undefined) ?? []));
  return lines;
}

export function targetAt(lines: ProgramLine[], slot: number) {
  const line = lines[slot];
  const next = lines.slice(slot).find((entry) => 'op' in entry);
  return {
    operand: next?.id ?? programEnd,
    beforeCommentId: line && !('op' in line) ? line.id : undefined,
  };
}

export function jumpRow(instructions: Instruction[], lines: ProgramLine[], jump: Instruction) {
  const index = jumpTargetIndex(instructions, jump.operand);
  if (index < 0) return -1;
  const target = instructions[index];
  if (jump.beforeCommentId) {
    const slot = lines.findIndex((line) => !('op' in line) && line.id === jump.beforeCommentId
      && line.beforeInstructionId === target?.id);
    if (slot >= 0) return slot;
  }
  return target ? lines.findIndex((line) => 'op' in line && line.id === target.id) : lines.length;
}

export function jumpTargetIndex(instructions: Instruction[], operand: Instruction['operand']): number {
  if (typeof operand !== 'string') return -1;
  if (operand === programEnd) return instructions.length;
  if (operand === 'a') return instructions.length ? 0 : -1;
  if (/^\d+$/.test(operand)) {
    const index = Number(operand);
    return index < instructions.length ? index : -1;
  }
  return instructions.findIndex(({ id }) => id === operand);
}
