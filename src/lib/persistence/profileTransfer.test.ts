import { describe, expect, it } from 'vitest';
import type { Program } from '#lib/core/types';
import { defaultProfilePreferences, type PlayerProfile, type SolutionProof } from './profiles';
import { decodeProfileTransfer, encodeProfileTransfer, ProfileTransferError, suggestProfileName } from './profileTransfer';

const levelId = '01-the-intake-switch';
const nextLevel = '02-the-recurring-file';
const solution = Array.from({ length: 6 }, (_, index) => ({
  id: `step-${index}`, op: index % 2 === 0 ? 'input' as const : 'output' as const,
}));
const proof = { seed: 11, instructions: solution, steps: 12 };
const { workflowPosition: _, ...preferences } = defaultProfilePreferences('en');
const profile: PlayerProfile = {
  id: 'local-profile-id',
  name: 'Älex',
  nameKey: 'älex',
  preferences: { ...preferences, workflowPosition: { x: 14, y: 29 } },
  selectedLevelId: levelId,
  seenScenes: [levelId],
  progress: { [levelId]: { completedAt: 12, sizePassed: true, speedPassed: true } },
  proofs: { [levelId]: { size: proof, speed: proof } },
};
const program: Program = {
  id: 'first-program',
  levelId,
  instructions: [{ id: 'a', op: 'input' }, { id: 'b', op: 'store', operand: { mode: 'indirect', slot: 1 } }, { id: 'c', op: 'jump' }],
  comments: [{ id: 'comment', text: 'Notiz', beforeInstructionId: 'b' }],
  editHistory: { undo: [{ instructions: [{ id: 'a', op: 'input' }], comments: [] }], redo: [{ instructions: [], comments: [] }] },
  updatedAt: 12,
};

describe('profile transfer', () => {
  it('preserves comments and board names on verified solutions', () => {
    const archive = '04-the-interim-archive';
    const annotated = {
      seed: 0,
      instructions: [
        { id: 'a', op: 'input' }, { id: 'b', op: 'store', operand: 0 },
        { id: 'c', op: 'input' }, { id: 'd', op: 'output' },
        { id: 'e', op: 'load', operand: 0 }, { id: 'f', op: 'output' },
      ],
      comments: program.comments,
      memoryNames: { 0: 'first' },
    } satisfies SolutionProof;
    const scored = { ...annotated, steps: 12 };
    const saved = {
      ...profile,
      progress: { [archive]: profile.progress[levelId] },
      proofs: { [archive]: { size: scored, speed: scored } },
    };

    const restored = decodeProfileTransfer(encodeProfileTransfer(saved, []).source);

    expect(restored.transfer.proofs[archive].size).toMatchObject(annotated);
  });

  it.each([1, 2, 3])('rejects profile file version %s', (version) => {
    const source = JSON.parse(encodeProfileTransfer(profile, []).source);
    expect(() => decodeProfileTransfer(JSON.stringify({ ...source, version })))
      .toThrow(new ProfileTransferError('unsupported-version'));
  });

  it('round-trips board names and their history', () => {
    const named: Program = {
      ...program,
      levelId: '04-the-interim-archive',
      memoryNames: { 0: 'cnt' },
      editHistory: { undo: [{ instructions: [], comments: [], memoryNames: { 1: '#max' } }], redo: [] },
    };

    const restored = decodeProfileTransfer(encodeProfileTransfer(profile, [named]).source);

    expect(restored.transfer.programs).toEqual([named]);
  });

  it('round-trips saved state and edit history without device-local fields', () => {
    expect(decodeProfileTransfer(encodeProfileTransfer(profile, [program]).source).transfer).toMatchObject({
      name: profile.name,
      preferences,
      selectedLevelId: levelId,
      seenScenes: [levelId],
      progress: { [levelId]: { ...profile.progress[levelId], bestSpeed: 12, bestSize: 6 } },
      programs: [program],
    });
  });

  it.each([true, false])('round-trips a dialogue voice preference of %s', (storyVoicesEnabled) => {
    const source = encodeProfileTransfer({ ...profile, preferences: { ...profile.preferences, storyVoicesEnabled } }, []).source;

    expect(decodeProfileTransfer(source).transfer.preferences.storyVoicesEnabled).toBe(storyVoicesEnabled);
  });

  it('defaults legacy profile transfers to enabled dialogue voices', () => {
    const file = JSON.parse(encodeProfileTransfer(profile, []).source);
    delete file.profile.preferences.storyVoicesEnabled;

    expect(decodeProfileTransfer(JSON.stringify(file)).transfer.preferences.storyVoicesEnabled).toBe(true);
  });

  it('rejects malformed dialogue voice preferences', () => {
    const file = JSON.parse(encodeProfileTransfer(profile, []).source);
    file.profile.preferences.storyVoicesEnabled = 'true';

    expect(() => decodeProfileTransfer(JSON.stringify(file))).toThrow(new ProfileTransferError('invalid-file'));
  });

  it.each([
    ['broken JSON', '{'],
    ['another file format', JSON.stringify({ format: 'something-else', version: 1 })],
  ])('rejects %s', (_, source) => {
    expect(() => decodeProfileTransfer(source)).toThrow(new ProfileTransferError('invalid-file'));
  });

  it('distinguishes unsupported versions from damaged files', () => {
    const source = JSON.parse(encodeProfileTransfer(profile, []).source);
    expect(() => decodeProfileTransfer(JSON.stringify({ ...source, version: source.version + 1 })))
      .toThrow(new ProfileTransferError('unsupported-version'));
  });

  it.each([
    ['memory names on unavailable slots', [{ ...program, memoryNames: { 2: 'cnt' } }]],
    ['excessive memory names', [{ ...program, levelId: '04-the-interim-archive', memoryNames: { 0: 'counter' } }]],
    ['duplicate program IDs', [program, program]],
    ['unknown instructions', [{ ...program, instructions: [{ id: 'a', op: 'unknown' }] }]],
    ['instruction-only history snapshots', [{ ...program, editHistory: { undo: [[{ id: 'a', op: 'input' }]], redo: [] } }]],
    ['invalid history snapshots', [{ ...program, editHistory: { undo: [null], redo: [] } }]],
  ])('rejects %s anywhere in the file', (_, programs) => {
    const source = JSON.parse(encodeProfileTransfer(profile, [program]).source);
    source.profile.programs = programs;
    expect(() => decodeProfileTransfer(JSON.stringify(source))).toThrow(new ProfileTransferError('invalid-file'));
  });

  it('only restores solved levels and goals reproduced by legal programs', () => {
    const source = JSON.parse(encodeProfileTransfer(profile, []).source);
    const claim = { completedAt: 22, sizePassed: true, speedPassed: true };
    source.profile.selectedLevelId = '03-stamp-order';
    source.profile.seenScenes.push(nextLevel);
    source.profile.progress[nextLevel] = claim;
    source.profile.proofs[nextLevel] = { size: { seed: 0, instructions: [] }, speed: { seed: 0, instructions: [] } };
    source.profile.proofs[levelId].speed.steps = 1;
    source.profile.progress[levelId].bestSize = 1;
    source.profile.progress[levelId].sizePassed = false;
    source.profile.progress[levelId].speedPassed = false;
    const review = decodeProfileTransfer(JSON.stringify(source));
    expect(review.transfer.progress).toEqual({ [levelId]: { ...profile.progress[levelId], bestSpeed: 12, bestSize: 6 } });
    expect(review.transfer.seenScenes).toEqual([levelId]);
    expect(review.transfer.selectedLevelId).toBe(nextLevel);
    expect(review.unverifiedLevels).toEqual([nextLevel]);
  });

  it('retains the comment position of a jump to the end', () => {
    const draft: Program = {
      ...program,
      instructions: [{ id: 'skip', op: 'jump', operand: '@end', beforeCommentId: 'tail' }],
      comments: [{ id: 'tail', text: 'done' }],
    };
    const exported = encodeProfileTransfer(profile, [draft]);

    const imported = decodeProfileTransfer(exported.source);

    expect(imported.transfer.programs).toEqual([draft]);
  });

  it('only uses recorded proofs to verify completed levels', () => {
    const draft = { ...program, instructions: solution };
    const exported = encodeProfileTransfer({ ...profile, proofs: {} }, [draft]);
    expect(exported.unverifiedLevels).toEqual([levelId]);
    expect(decodeProfileTransfer(exported.source)).toMatchObject({
      transfer: { progress: {}, programs: [draft] },
      unverifiedLevels: [levelId],
    });
  });

  it('uses the current speed target to verify a recorded goal', () => {
    const slowProof = {
      seed: 0,
      instructions: [
        { id: 'a', op: 'input' },
        { id: 'b', op: 'output' },
        { id: 'c', op: 'jump', operand: 'a' },
      ],
      steps: 23,
    } satisfies NonNullable<PlayerProfile['proofs']>[string]['speed'];
    const completedProfile: PlayerProfile = {
      ...profile,
      progress: { [nextLevel]: { completedAt: 12, sizePassed: true, speedPassed: true } },
      proofs: { [nextLevel]: { size: slowProof, speed: slowProof } },
    };

    const exported = encodeProfileTransfer(completedProfile, []);
    const imported = decodeProfileTransfer(exported.source);

    expect(imported.transfer.progress[nextLevel]).toEqual({
      completedAt: 12, sizePassed: true, speedPassed: false, bestSize: 3, bestSpeed: 23,
    });
    expect(exported.unverifiedGoals).toBe(1);
    expect(imported.unverifiedGoals).toBe(1);
  });

});

describe('import names', () => {
  it('uses the first free suffix according to the existing naming rules', () => {
    expect(suggestProfileName('Älex', [{ name: 'A\u0308LEX' }, { name: 'älex (2)' }])).toBe('Älex (3)');
  });

  it('preserves a free name and keeps suffixed names within the length limit', () => {
    const name = '😃'.repeat(20);
    expect(suggestProfileName(name, [])).toBe(name);
    expect(suggestProfileName(name, [{ name }])).toBe(`${'😃'.repeat(18)} (2)`);
  });
});
