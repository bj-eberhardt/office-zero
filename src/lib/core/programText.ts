import { isJump, jumpTargetIndex, withJumpLabels } from './jumpTargets';
import { commandLabels, formatMemoryOperand, opCodes } from './types';
import type { Instruction, OpCode, ProgramComment } from './types';

const HEADER = '-- OFFICE ZERO | WORKFLOW FILE --';
const INDENT = '    ';
const opcodes = new Map<string, OpCode>(opCodes.map((op) => [commandLabels[op], op]));
const labelPattern = /^[a-z][a-z0-9_]*$/i;

export type ProgramTextErrorCode = 'unknown-command' | 'unavailable-command' | 'invalid-operand' |
  'indirect-address' | 'duplicate-label' | 'unknown-label';
export type ProgramTextError = { code: ProgramTextErrorCode; line: number; token?: string };
type ParseResult = { ok: true; instructions: Instruction[]; comments: ProgramComment[] } | { ok: false; error: ProgramTextError };

function failure(code: ProgramTextErrorCode, line: number, token?: string): ParseResult {
  return { ok: false, error: { code, line, token } };
}

const commentLimit = 12;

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
  const labels = new Map<string, number>();
  const jumps: { instruction: Instruction; label: string; line: number }[] = [];
  const commentsByIndex = new Map<number, string>();

  for (let index = 0; index < lines.length; index += 1) {
    const line = index + 1;
    const raw = lines[index].trimStart();
    const text = raw.split('--', 1)[0].trim();
    if (!text) continue;

    const commentMatch = raw.match(/^COMMENT(?:[ \t]+(.*))?$/i);
    if (commentMatch) {
      const comment = commentMatch[1] ?? '';
      if (Array.from(comment).length <= commentLimit && !commentsByIndex.has(instructions.length)) {
        commentsByIndex.set(instructions.length, comment);
      }
      continue;
    }

    if (text.endsWith(':')) {
      const label = text.slice(0, -1).toLowerCase();
      if (!labelPattern.test(label)) return failure('invalid-operand', line, label);
      if (labels.has(label)) return failure('duplicate-label', line, label);
      labels.set(label, instructions.length);
      continue;
    }

    const { token, command, op, operands: [operand, ...extra] } = readCommand(text);
    if (!op) return failure('unknown-command', line, token);
    if (!allowed.has(op)) return failure('unavailable-command', line, command);
    if (extra.length) return failure('invalid-operand', line, operand);

    const instruction: Instruction = { id: crypto.randomUUID(), op };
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

  for (const { instruction, label, line } of jumps) {
    const index = labels.get(label);
    if (index === undefined || !instructions[index]) return failure('unknown-label', line, label);
    instruction.operand = instructions[index].id;
    instruction.jumpLabel = label;
  }
  const parsedComments: ProgramComment[] = [];
  for (const [index, text] of commentsByIndex) {
    parsedComments.push({
      id: crypto.randomUUID(),
      text,
      beforeInstructionId: instructions[index]?.id,
    });
  }
  return { ok: true, instructions: withJumpLabels(instructions), comments: parsedComments };
}

export function serializeProgramText(instructions: Instruction[], comments: ProgramComment[] = []): string {
  const labelled = withJumpLabels(instructions);
  const targets = new Map<number, string[]>();
  for (const instruction of labelled) {
    if (!isJump(instruction.op) || !instruction.jumpLabel) continue;
    const index = jumpTargetIndex(labelled, instruction.operand);
    if (index < 0) continue;
    const labels = targets.get(index) ?? [];
    labels.push(instruction.jumpLabel);
    targets.set(index, labels);
  }

  const lines = [HEADER, ''];
  const commentsByIndex = new Map<number, ProgramComment>();
  for (const comment of comments) {
    const target = comment.beforeInstructionId === undefined
      ? instructions.length
      : instructions.findIndex(({ id }) => id === comment.beforeInstructionId);
    const index = target < 0 ? instructions.length : target;
    commentsByIndex.set(index, comment);
  }
  for (const [index, instruction] of labelled.entries()) {
    for (const label of targets.get(index) ?? []) lines.push(`${label}:`);
    const comment = commentsByIndex.get(index);
    if (comment) lines.push(`${INDENT}COMMENT ${Array.from(comment.text).slice(0, commentLimit).join('')}`);
    const operand = isJump(instruction.op) ? instruction.jumpLabel : instruction.operand;
    const text = typeof operand === 'object' ? formatMemoryOperand(operand) : operand;
    lines.push(`${INDENT}${commandLabels[instruction.op]}${text === undefined ? '' : ` ${text}`}`);
  }
  const finalComment = commentsByIndex.get(instructions.length);
  if (finalComment) lines.push(`${INDENT}COMMENT ${Array.from(finalComment.text).slice(0, commentLimit).join('')}`);
  return `${lines.join('\n')}\n`;
}
