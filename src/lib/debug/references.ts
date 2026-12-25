import { resolveLevel } from '#lib/content/rounds';
import { parseProgramText } from '#lib/core/programText';
import { evaluate } from '#lib/core/interpreter';
import type { Instruction, LevelConfig } from '#lib/core/types';
import catalog from './reference-programs.json';

export const referencePrograms: Record<string, string[]> = catalog;

export function getFastestReference(config: LevelConfig): { instructions: Instruction[]; steps: number } | undefined {
  const level = resolveLevel(config, 0);
  let best: { instructions: Instruction[]; steps: number } | undefined;
  for (const source of referencePrograms[level.id] ?? []) {
    const parsed = parseProgramText(source, level.availableOps, level);
    if (!parsed.ok) continue;

    const { instructions } = parsed;
    const result = evaluate({ id: 'reference', levelId: level.id, instructions, updatedAt: 0 }, level);
    if (result.passed && (!best || result.speed < best.steps
      || (result.speed === best.steps && instructions.length < best.instructions.length))) {
      best = { instructions, steps: result.speed };
    }
  }
  return best;
}
