import type { EvaluationResult, Language, Program } from '#lib/core/types';
import type { PlaybackSpeed } from '#lib/playbackSpeed';
import type { WorkerVariant } from './workerPreference';

export const MAX_PROFILE_NAME_LENGTH = 40;
export const PROFILE_CHANGES_CHANNEL = 'office-zero-profile-changes';
export const DEFAULT_STORY_VOICES_ENABLED = true;

export interface ProfilePreferences {
  language: Language;
  reducedMotion: boolean;
  storyVoicesEnabled?: boolean;
  workerVariant: WorkerVariant;
  workerHintSeen: boolean;
  walkthroughPending?: boolean;
  playbackSpeed: PlaybackSpeed;
  levelRailCollapsed: boolean | null;
  workflowPosition: { x: number; y: number } | null;
}

export interface LevelProgress {
  completedAt: number;
  sizePassed: boolean;
  speedPassed: boolean;
  bestSize?: number;
  bestSpeed?: number;
}

export interface SolutionProof extends Pick<Program, 'instructions' | 'comments' | 'memoryNames'> {
  seed: number;
}

export interface SolutionProofPair {
  size: SolutionProof;
  speed: SolutionProof;
}

export interface LevelProofs extends SolutionProofPair {
  size: SolutionProof & { steps: number };
  speed: SolutionProof & { steps: number };
}

export interface ProfileSummary {
  id: string;
  name: string;
}

export interface PlayerProfile extends ProfileSummary {
  nameKey: string;
  preferences: ProfilePreferences;
  selectedLevelId: string | null;
  seenScenes: string[];
  progress: Record<string, LevelProgress>;
  proofs?: Record<string, LevelProofs>;
}

export type ProfileListEntry = ProfileSummary & Pick<PlayerProfile, 'progress'>;

export function defaultProfilePreferences(language: Language): ProfilePreferences {
  return {
    language,
    reducedMotion: false,
    storyVoicesEnabled: DEFAULT_STORY_VOICES_ENABLED,
    workerVariant: 'male',
    workerHintSeen: false,
    playbackSpeed: 1,
    levelRailCollapsed: null,
    workflowPosition: null,
  };
}

export function normalizeProfileName(value: string) {
  const name = value.trim().normalize('NFC');
  if (!name || name.length > MAX_PROFILE_NAME_LENGTH) return null;
  return { name, nameKey: name.toLowerCase().normalize('NFC') };
}

export function mergeLevelProgress(
  previous: LevelProgress | undefined,
  result: Omit<LevelProgress, 'completedAt'> & Partial<Pick<EvaluationResult, 'size' | 'speed'>>,
  completedAt: number,
): LevelProgress {
  const bestSize = Math.min(previous?.bestSize ?? Infinity, result.bestSize ?? result.size ?? Infinity);
  const bestSpeed = Math.min(previous?.bestSpeed ?? Infinity, result.bestSpeed ?? result.speed ?? Infinity);
  return {
    completedAt: previous?.completedAt ?? completedAt,
    sizePassed: previous?.sizePassed || result.sizePassed,
    speedPassed: previous?.speedPassed || result.speedPassed,
    ...(Number.isFinite(bestSize) ? { bestSize } : {}),
    ...(Number.isFinite(bestSpeed) ? { bestSpeed } : {}),
  };
}

export function recordSolutionProof(
  previous: LevelProofs | undefined,
  proof: SolutionProof,
  steps: number,
): LevelProofs {
  const scored = { ...proof, steps };
  return {
    size: !previous || scored.instructions.length < previous.size.instructions.length ? scored : previous.size,
    speed: !previous || scored.steps < previous.speed.steps ? scored : previous.speed,
  };
}

export function matchingProofs(progress?: LevelProgress, proofs?: LevelProofs): Partial<LevelProofs> {
  if (!progress || !proofs) return {};
  return {
    size: proofs.size.instructions.length === progress.bestSize ? proofs.size : undefined,
    speed: proofs.speed.steps === progress.bestSpeed ? proofs.speed : undefined,
  };
}

export function recordCompletion(
  previous: LevelProgress | undefined,
  previousProofs: LevelProofs | undefined,
  result: EvaluationResult,
  completedAt: number,
  proof: SolutionProof,
) {
  const proofs = recordSolutionProof(previousProofs, proof, result.speed);
  const progress = mergeLevelProgress(previous, {
    ...result,
    bestSize: proofs.size.instructions.length,
    bestSpeed: proofs.speed.steps,
  }, completedAt);
  return { progress, proofs };
}
