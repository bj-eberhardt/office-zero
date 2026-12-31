import { createId } from '#lib/createId';
import type { Instruction, ProgramComment } from './types';

export class BreakpointGate {
  stoppedAt: string | null = null;

  reset() {
    this.stoppedAt = null;
  }

  stopBefore(id: string, marked: ReadonlySet<string>): boolean {
    // Resuming retries the same queued instruction. Release exactly that visit.
    if (this.stoppedAt === id || !marked.has(id)) {
      this.reset();
      return false;
    }
    this.stoppedAt = id;
    return true;
  }
}

// A record may share instruction IDs with the draft or its undo history.
export function copyInstructions(instructions: Instruction[], comments: ProgramComment[] = []) {
  const copy = structuredClone({ instructions, comments });
  const ids = new Map<string, string>();
  for (const instruction of copy.instructions) {
    const id = createId();
    ids.set(instruction.id, id);
    instruction.id = id;
  }
  for (const instruction of copy.instructions) {
    if (typeof instruction.operand === 'string') {
      instruction.operand = ids.get(instruction.operand) ?? instruction.operand;
    }
  }
  for (const comment of copy.comments) {
    if (comment.beforeInstructionId) comment.beforeInstructionId = ids.get(comment.beforeInstructionId);
  }
  return copy;
}
