import { resolveLevel } from '#lib/content/rounds';
import { evaluate } from '#lib/core/interpreter';
import type { LevelConfig, Program } from '#lib/core/types';
import { mergeLevelProgress, recordSolutionProof } from './profiles';
import type { LevelProgress, LevelProofs, SolutionProofPair } from './profiles';

export function verifyLevelProofs(
  level: LevelConfig,
  completedAt: number,
  saved: SolutionProofPair,
) {
  let progress: LevelProgress | undefined;
  let proofs: LevelProofs | undefined;
  for (const proof of new Set([saved.size, saved.speed])) {
    if (!proof.instructions.every(({ op }) => level.availableOps.includes(op))) continue;
    const program: Program = { id: level.id, levelId: level.id, instructions: proof.instructions, updatedAt: completedAt };
    const result = evaluate(program, resolveLevel(level, proof.seed));
    if (!result.passed) continue;
    proofs = recordSolutionProof(proofs, proof, result.speed);
    progress = mergeLevelProgress(progress, result, completedAt);
  }
  return { progress, proofs };
}
