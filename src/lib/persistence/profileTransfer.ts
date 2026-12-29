import { memoryNameLimit } from '#lib/core/programText';
import { isCampaignLevelUnlocked, levels } from '#lib/content/levels';
import { opCodes, type Instruction, type Program, type ProgramComment } from '#lib/core/types';
import { PLAYBACK_SPEEDS } from '#lib/playbackSpeed';
import { verifyLevelProofs } from './progressProofs';
import { DEFAULT_STORY_VOICES_ENABLED, MAX_PROFILE_NAME_LENGTH, normalizeProfileName } from './profiles';
import type { LevelProgress, LevelProofs, PlayerProfile, ProfilePreferences, SolutionProof, SolutionProofPair } from './profiles';

const format = 'office-zero-profile';
const version = 4;

export type ProfileTransfer = Pick<PlayerProfile, 'name' | 'selectedLevelId' | 'seenScenes' | 'progress'> & {
  preferences: Omit<ProfilePreferences, 'workflowPosition' | 'walkthroughPending'>;
  programs: Program[];
  proofs: Record<string, LevelProofs>;
};

type TransferPayload = Omit<ProfileTransfer, 'progress' | 'proofs'> & {
  progress: Record<string, Pick<LevelProgress, 'completedAt' | 'sizePassed' | 'speedPassed'>>;
  proofs: Record<string, SolutionProofPair>;
};

export interface TransferWarnings {
  unverifiedLevels: string[];
  unverifiedGoals: number;
}

export class ProfileTransferError extends Error {
  constructor(readonly code: 'invalid-file' | 'unsupported-version' | 'file-read') {
    super(code);
  }
}

export function encodeProfileTransfer(profile: PlayerProfile, programs: Program[]) {
  const { name, selectedLevelId, seenScenes, progress, proofs } = profile;
  const { workflowPosition: _workflowPosition, walkthroughPending: _walkthroughPending, ...preferences } = profile.preferences;
  const data = {
    name, selectedLevelId, seenScenes, progress, programs, proofs: proofs ?? {},
    preferences: { ...preferences, storyVoicesEnabled: preferences.storyVoicesEnabled ?? DEFAULT_STORY_VOICES_ENABLED },
  };
  const { transfer, ...warnings } = verifyProgress(data);
  const scoredProgress = Object.fromEntries(Object.entries(progress).map(([id, { completedAt, sizePassed, speedPassed }]) => {
    const verified = transfer.progress[id];
    return [id, { completedAt, sizePassed, speedPassed, bestSize: verified?.bestSize, bestSpeed: verified?.bestSpeed }];
  }));
  return {
    ...warnings,
    source: JSON.stringify({ format, version, profile: { ...data, progress: scoredProgress, proofs: transfer.proofs } }, null, 2),
  };
}

export function decodeProfileTransfer(source: string) {
  let document: unknown;
  try {
    document = JSON.parse(source);
  } catch {
    throw new ProfileTransferError('invalid-file');
  }
  if (!isRecord(document) || document.format !== format || !Number.isSafeInteger(document.version)) {
    throw new ProfileTransferError('invalid-file');
  }
  if (document.version !== version) throw new ProfileTransferError('unsupported-version');
  if (!isProfileTransfer(document.profile)) throw new ProfileTransferError('invalid-file');
  const { preferences } = document.profile;
  return verifyProgress({
    ...document.profile,
    preferences: { ...preferences, storyVoicesEnabled: preferences.storyVoicesEnabled ?? DEFAULT_STORY_VOICES_ENABLED },
  });
}

function verifyProgress(data: TransferPayload): TransferWarnings & { transfer: ProfileTransfer } {
  const progress: ProfileTransfer['progress'] = {};
  const proofs: ProfileTransfer['proofs'] = {};
  let unverifiedGoals = 0;
  for (const level of levels) {
    if (!Object.hasOwn(data.progress, level.id) || !Object.hasOwn(data.proofs, level.id)) continue;
    const claimed = data.progress[level.id];
    const result = verifyLevelProofs(level, claimed.completedAt, data.proofs[level.id]);
    if (!result.progress || !result.proofs) continue;
    progress[level.id] = result.progress;
    proofs[level.id] = result.proofs;
    if (claimed.sizePassed && !result.progress.sizePassed) unverifiedGoals += 1;
    if (claimed.speedPassed && !result.progress.speedPassed) unverifiedGoals += 1;
  }
  const completed = Object.keys(progress);
  let selectedLevelId = data.selectedLevelId;
  if (selectedLevelId !== null && !isCampaignLevelUnlocked(levels.findIndex(({ id }) => id === selectedLevelId), completed)) {
    const fallback = completed.length ? levels.findLast((_, index) => isCampaignLevelUnlocked(index, completed)) : undefined;
    selectedLevelId = fallback?.id ?? null;
  }
  return {
    transfer: { ...data, progress, proofs, selectedLevelId, seenScenes: data.seenScenes.filter((id) => Object.hasOwn(progress, id)) },
    unverifiedLevels: Object.keys(data.progress).filter((id) => !Object.hasOwn(progress, id)),
    unverifiedGoals,
  };
}

export function suggestProfileName(name: string, profiles: ReadonlyArray<{ name: string }>): string {
  const usedNames = new Set(profiles.map((profile) => normalizeProfileName(profile.name)?.nameKey));
  const base = normalizeProfileName(name)?.name ?? name;
  let candidate = base;
  for (let number = 2; usedNames.has(normalizeProfileName(candidate)?.nameKey); number += 1) {
    const suffix = ` (${number})`;
    const stem = base.slice(0, MAX_PROFILE_NAME_LENGTH - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
    candidate = `${stem}${suffix}`;
  }
  return candidate;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isTimestamp(value: unknown): boolean {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15;
}

function isPreferences(value: unknown): value is ProfileTransfer['preferences'] {
  return isRecord(value)
    && (value.language === 'de' || value.language === 'en')
    && (value.workerVariant === 'male' || value.workerVariant === 'female')
    && typeof value.reducedMotion === 'boolean'
    && (value.storyVoicesEnabled === undefined || typeof value.storyVoicesEnabled === 'boolean')
    && typeof value.workerHintSeen === 'boolean'
    && PLAYBACK_SPEEDS.some((speed) => speed === value.playbackSpeed)
    && (value.levelRailCollapsed === null || typeof value.levelRailCollapsed === 'boolean');
}

function isProgress(value: unknown): value is TransferPayload['progress'] {
  return isRecord(value) && Object.entries(value).every(([id, entry]) =>
    isId(id) && isRecord(entry) && isTimestamp(entry.completedAt)
    && typeof entry.sizePassed === 'boolean' && typeof entry.speedPassed === 'boolean',
  );
}

function isSolutionProof(value: unknown, slots: readonly number[] | undefined): value is SolutionProof {
  return isRecord(value) && typeof value.seed === 'number' && (value.seed >>> 0) === value.seed
    && validMemoryNames(value.memoryNames, slots)
    && isProgramContent(value.instructions, value.comments);
}

function isProofs(value: unknown): value is TransferPayload['proofs'] {
  return isRecord(value) && Object.entries(value).every(([id, entry]) => {
    const slots = levels.find((level) => level.id === id)?.memorySlots;
    return isId(id) && isRecord(entry) && isSolutionProof(entry.size, slots) && isSolutionProof(entry.speed, slots);
  });
}

function isInstruction(value: unknown): value is Instruction {
  if (!isRecord(value) || !isId(value.id) || !opCodes.some((op) => op === value.op)) return false;
  const { operand, jumpLabel } = value;
  return (value.beforeCommentId === undefined || isId(value.beforeCommentId))
    && (jumpLabel === undefined || typeof jumpLabel === 'string')
    && (operand === undefined || typeof operand === 'string' || Number.isSafeInteger(operand)
      || (isRecord(operand) && operand.mode === 'indirect' && Number.isSafeInteger(operand.slot)));
}

function isComment(value: unknown): value is ProgramComment {
  return isRecord(value) && isId(value.id) && typeof value.text === 'string'
    && (value.beforeInstructionId === undefined || isId(value.beforeInstructionId));
}

function hasUniqueIds(ids: string[]): boolean {
  return new Set(ids).size === ids.length;
}

function isProgramContent(instructions: unknown, comments?: unknown): boolean {
  if (!Array.isArray(instructions) || !instructions.every(isInstruction)) return false;
  const ids = instructions.map(({ id }) => id);
  if (comments === undefined) return hasUniqueIds(ids);
  return Array.isArray(comments) && comments.every(isComment) && hasUniqueIds([...ids, ...comments.map(({ id }) => id)]);
}

function validMemoryNames(names: unknown, slots: readonly number[] | undefined): boolean {
  if (names === undefined) return true;
  return isRecord(names) && !Array.isArray(names) && Object.entries(names).every(([key, name]) =>
    String(Number(key)) === key && slots?.includes(Number(key)) && typeof name === 'string'
    && name.trim() === name && name.length > 0 && !/[\r\n]/.test(name) && Array.from(name).length <= memoryNameLimit);
}

function isHistoryStack(value: unknown, slots: readonly number[] | undefined): boolean {
  return Array.isArray(value) && value.every((snapshot: unknown) => isRecord(snapshot)
    && validMemoryNames(snapshot.memoryNames, slots)
    && Array.isArray(snapshot.comments) && isProgramContent(snapshot.instructions, snapshot.comments));
}

function isProgram(value: unknown): value is Program {
  if (!isRecord(value) || !isId(value.id) || !isId(value.levelId) || !isTimestamp(value.updatedAt)
    || !isProgramContent(value.instructions, value.comments)) return false;
  const slots = levels.find((level) => level.id === value.levelId)?.memorySlots;
  if (!validMemoryNames(value.memoryNames, slots)) return false;
  const history = value.editHistory;
  return history === undefined || (isRecord(history) && isHistoryStack(history.undo, slots) && isHistoryStack(history.redo, slots));
}

function isProfileTransfer(value: unknown): value is TransferPayload {
  return isRecord(value) && typeof value.name === 'string' && normalizeProfileName(value.name) !== null
    && isPreferences(value.preferences) && (value.selectedLevelId === null || isId(value.selectedLevelId))
    && Array.isArray(value.seenScenes) && value.seenScenes.every(isId) && isProgress(value.progress) && isProofs(value.proofs)
    && Array.isArray(value.programs) && value.programs.every(isProgram) && hasUniqueIds(value.programs.map(({ id }) => id));
}
