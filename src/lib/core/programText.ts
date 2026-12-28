import { createId } from '#lib/createId';
import { isJump, jumpRow, programLines, targetAt, withJumpLabels } from './jumpTargets';
import { commandLabels, formatMemoryOperand, opCodes } from './types';
import type { Instruction, MemoryNames, OpCode, ProgramComment } from './types';

const HEADER = '-- OFFICE ZERO | WORKFLOW FILE --';
const INDENT = '    ';
const opcodes = new Map<string, OpCode>(opCodes.map((op) => [commandLabels[op], op]));
const labelPattern = /^[a-z][a-z0-9_]*$/i;

export type ProgramTextErrorCode = 'unknown-command' | 'unavailable-command' | 'invalid-operand' |
  'indirect-address' | 'duplicate-label' | 'unknown-label' | 'duplicate-address' | 'missing-name' | 'long-name';
export type ProgramTextError = { code: ProgramTextErrorCode; line: number; token?: string };
type ParseResult = { ok: true; instructions: Instruction[]; comments: ProgramComment[]; memoryNames: MemoryNames } | { ok: false; error: ProgramTextError };

function failure(code: ProgramTextErrorCode, line: number, token?: string): ParseResult {
  return { ok: false, error: { code, line, token } };
}

export const memoryNameLimit = 6;
export const commentLimit = 20;

function readCommand(text: string) {
  const [token, ...operands] = text.split(/\s+/);
  const command = token.toUpperCase();
  const op = opcodes.get(command);
  if (operands.length) {
    const compound = `${command} ${operands[0].toUpperCase()}`;
    const compoundOp = opcodes.get(compound);
    // A two-token JUMP can target a label named ZERO, NEGATIVE, or EMPTY.
    if (compoundOp && (operands.length > 1 || !op)) {
      return { token, command: compound, op: compoundOp, operands: operands.slice(1) };
    }
  }
  return { token, command, op, operands };
}

export function parseProgramText(source: string, availableOps: OpCode[], options: { allowIndirect?: boolean; memorySlots?: readonly number[] } = {}): ParseResult {
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  const allowed = new Set(availableOps);
  const instructions: Instruction[] = [];
  const memoryNames: MemoryNames = {};
  const labels = new Map<string, number>();
  const jumps: { instruction: Instruction; label: string; line: number }[] = [];
  const comments: { index: number; text: string }[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = index + 1;
    const raw = lines[index].trimStart();
    const text = raw.split('--', 1)[0].trim();
    if (!text) continue;

    // A name can itself contain "--" or end in a colon.
    if (/^MEM(?:\s|$)/i.test(raw)) {
      const match = raw.trimEnd().match(/^MEM\s+(\d+)(?:\s+([\s\S]*))?$/i);
      const address = Number(match?.[1]);
      if (!match || address > 99 || (options.memorySlots && !options.memorySlots.includes(address))) {
        return failure('invalid-operand', line);
      }
      if (Object.hasOwn(memoryNames, address)) return failure('duplicate-address', line);
      const name = match[2]?.trim();
      if (!name) return failure('missing-name', line);
      if (Array.from(name).length > memoryNameLimit) return failure('long-name', line);
      memoryNames[address] = name;
      continue;
    }

    const commentMatch = raw.match(/^COMMENT(?:[ \t]+(.*))?$/i);
    if (commentMatch) {
      const comment = commentMatch[1] ?? '';
      if (Array.from(comment).length <= commentLimit) {
        comments.push({ index: instructions.length, text: comment });
      }
      continue;
    }

    if (text.endsWith(':')) {
      const label = text.slice(0, -1).toLowerCase();
      if (!labelPattern.test(label)) return failure('invalid-operand', line, label);
      if (labels.has(label)) return failure('duplicate-label', line, label);
      labels.set(label, instructions.length + comments.length);
      continue;
    }

    const { token, command, op, operands: [operand, ...extra] } = readCommand(text);
    if (!op) return failure('unknown-command', line, token);
    if (!allowed.has(op)) return failure('unavailable-command', line, command);
    if (extra.length) return failure('invalid-operand', line, operand);

    const instruction: Instruction = { id: createId(), op };
    if (op === 'input' || op === 'output') {
      if (operand !== undefined) return failure('invalid-operand', line, operand);
    } else if (isJump(op)) {
      if (!operand || !labelPattern.test(operand)) return failure('invalid-operand', line, operand);
      jumps.push({ instruction, label: operand.toLowerCase(), line });
    } else {
      const pointer = operand?.match(/^\[(\d+)\]$/);
      if (pointer && !options.allowIndirect) return failure('indirect-address', line, operand);
      const address = Number(pointer?.[1] ?? operand);
      if ((!pointer && !/^\d+$/.test(operand ?? '')) || address > 99
        || (options.memorySlots !== undefined && !options.memorySlots.includes(address))) {
        return failure('invalid-operand', line, operand);
      }
      instruction.operand = pointer ? { mode: 'indirect', slot: address } : address;
    }
    instructions.push(instruction);
  }

  const parsedComments = comments.map(({ index, text }) => ({
    id: createId(),
    text,
    beforeInstructionId: instructions[index]?.id,
  }));
  const rows = programLines(instructions, parsedComments);
  for (const { instruction, label, line } of jumps) {
    const slot = labels.get(label);
    if (slot === undefined) return failure('unknown-label', line, label);
    Object.assign(instruction, targetAt(rows, slot));
    instruction.jumpLabel = label;
  }
  return { ok: true, instructions: withJumpLabels(instructions), comments: parsedComments, memoryNames };
}

export function serializeProgramText(instructions: Instruction[], comments: ProgramComment[] = [], memoryNames: MemoryNames = {}): string {
  const labelled = withJumpLabels(instructions);
  const rows = programLines(labelled, comments);
  const targets = new Map<number, string[]>();
  for (const instruction of labelled) {
    if (!isJump(instruction.op) || !instruction.jumpLabel) continue;
    const index = jumpRow(labelled, rows, instruction);
    if (index < 0) continue;
    const labels = targets.get(index) ?? [];
    labels.push(instruction.jumpLabel);
    targets.set(index, labels);
  }

  const lines = [HEADER, ''];
  for (const [address, name] of Object.entries(memoryNames)) lines.push('MEM ' + address + ' ' + name);
  if (lines.length > 2) lines.push('');
  for (const [index, instruction] of rows.entries()) {
    for (const label of targets.get(index) ?? []) lines.push(label + ':');
    if (!('op' in instruction)) {
      lines.push(INDENT + 'COMMENT ' + Array.from(instruction.text).slice(0, commentLimit).join(''));
      continue;
    }
    const operand = isJump(instruction.op) ? instruction.jumpLabel : instruction.operand;
    const text = typeof operand === 'object' ? formatMemoryOperand(operand) : operand;
    lines.push(`${INDENT}${commandLabels[instruction.op]}${text === undefined ? '' : ` ${text}`}`);
  }
  for (const label of targets.get(rows.length) ?? []) lines.push(label + ':');
  return `${lines.join('\n')}\n`;
}
