import { describe, expect, it } from 'vitest';
import { levels } from '#lib/content/levels';
import { getFastestReference } from './references';

describe('debug speed references', () => {
  it('finds a correct reference within the speed limit for every assignment', () => {
    for (const level of levels) {
      expect(getFastestReference(level)?.steps, level.id).toBeLessThanOrEqual(level.challenge!.speed);
    }
  });

  it.each([
    ['11-adjustment-entries', 56, 8],
    ['17-letter-distance', 44, 36],
    ['32-warehouse-coordinates', 471, 29],
  ])('selects the faster program for %s even when it uses more commands', (id, steps, size) => {
    const level = levels.find((candidate) => candidate.id === id);
    if (!level) throw new Error(`Missing assignment ${id}`);

    const reference = getFastestReference(level);

    expect(reference).toMatchObject({ steps });
    expect(reference?.instructions).toHaveLength(size);
  });
});
