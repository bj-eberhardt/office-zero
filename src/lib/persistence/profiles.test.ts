import { describe, expect, it } from 'vitest';
import { matchingProofs, mergeLevelProgress, normalizeProfileName, recordSolutionProof } from './profiles';

describe('profile names', () => {
  it('uses the same key across Unicode composition, case, and surrounding spaces', () => {
    expect(normalizeProfileName('  A\u0308nne ')).toEqual({ name: 'Änne', nameKey: 'änne' });
    expect(normalizeProfileName('änne')?.nameKey).toBe('änne');
  });

  it('requires a nonblank name of at most 40 characters', () => {
    expect(normalizeProfileName('   ')).toBeNull();
    expect(normalizeProfileName('A'.repeat(41))).toBeNull();
    expect(normalizeProfileName('A'.repeat(40))?.name).toHaveLength(40);
  });
});

describe('level progress', () => {
  it('keeps the first completion and goals earned in separate runs', () => {
    const first = mergeLevelProgress(undefined, { sizePassed: true, speedPassed: false }, 0);
    const second = mergeLevelProgress(first, { sizePassed: false, speedPassed: true }, 2);
    expect(mergeLevelProgress(second, { sizePassed: false, speedPassed: false }, 3)).toEqual({
      completedAt: 0, sizePassed: true, speedPassed: true,
    });
  });

  it('keeps the smallest command count and the fastest tempo across different completions', () => {
    const first = mergeLevelProgress(undefined, { sizePassed: false, speedPassed: false, size: 12, speed: 20 }, 1);
    const faster = mergeLevelProgress(first, { sizePassed: false, speedPassed: true, size: 14, speed: 15 }, 2);
    expect(mergeLevelProgress(faster, { sizePassed: true, speedPassed: false, size: 10, speed: 30 }, 3)).toEqual({
      completedAt: 1, sizePassed: true, speedPassed: true, bestSize: 10, bestSpeed: 15,
    });
  });

  it('retains the fastest and shortest solutions independently', () => {
    const short = { seed: 1, instructions: [{ id: 'one', op: 'input' as const }] };
    const fast = { seed: 2, instructions: [...short.instructions, { id: 'two', op: 'output' as const }] };
    const first = recordSolutionProof(undefined, short, 20);
    const improved = recordSolutionProof(first, fast, 12);
    const replay = recordSolutionProof(improved, { ...fast, seed: 3 }, 12);
    expect(replay).toEqual({ size: { ...short, steps: 20 }, speed: { ...fast, steps: 12 } });
  });

  it('only offers solutions matching the historical records', () => {
    const proofs = recordSolutionProof(undefined, { seed: 0, instructions: [{ id: 'a', op: 'input' }] }, 10);
    const progress = { completedAt: 1, sizePassed: true, speedPassed: true, bestSize: 1, bestSpeed: 8 };

    expect(matchingProofs(progress, proofs)).toEqual({ size: proofs.size });
    expect(matchingProofs(progress, undefined)).toEqual({});
    expect(matchingProofs({ ...progress, bestSize: 0, bestSpeed: 10 }, proofs)).toEqual({ speed: proofs.speed });
  });
});
