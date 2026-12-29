import type { EvaluationResult, Program } from '#lib/core/types';
import type { ProfilePreferences, recordCompletion, SolutionProof } from './profiles';
import { loadPrograms, saveLevelProgress, savePreferences, saveProgram, saveSeenScene, saveSelectedLevel } from './storage';

export interface CampaignSession {
  selectLevel: (id: string) => Promise<void>;
  loadPrograms: (levelId: string) => Promise<Program[]>;
  saveProgram: (program: Program) => Promise<void>;
  saveProgress: (id: string, result: EvaluationResult, completedAt: number, proof: SolutionProof) => Promise<ReturnType<typeof recordCompletion> | undefined>;
  saveSeenScene: (id: string) => Promise<void>;
  savePreferences: (preferences: Partial<ProfilePreferences>) => Promise<void>;
}

export function createCampaignSession(profileId: string): CampaignSession {
  return {
    selectLevel: (id) => saveSelectedLevel(profileId, id),
    loadPrograms: (levelId) => loadPrograms(profileId, levelId),
    saveProgram: (program) => saveProgram(profileId, program),
    saveProgress: (id, result, completedAt, proof) => saveLevelProgress(profileId, id, result, completedAt, proof),
    saveSeenScene: (id) => saveSeenScene(profileId, id),
    savePreferences: (preferences) => savePreferences(profileId, preferences),
  };
}
