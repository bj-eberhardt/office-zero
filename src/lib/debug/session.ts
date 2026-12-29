import { parseProgramText } from '#lib/core/programText';
import type { Language, LevelConfig, Program } from '#lib/core/types';
import type { CampaignSession } from '#lib/persistence/campaignSession';
import { defaultProfilePreferences, recordCompletion, type PlayerProfile, type ProfilePreferences } from '#lib/persistence/profiles';
import { debugMessages } from './messages';
import { getFastestReference, referencePrograms } from './references';

export { default as DebugPanel } from './DebugPanel.svelte';

const SELECTED_LEVEL_KEY = 'office-zero-debug-selected-level';
const PREFERENCES_KEY = 'office-zero-debug-preferences';
const PROFILE_KEY = 'office-zero-debug-profile';

type DebugProfile = Pick<PlayerProfile, 'progress' | 'seenScenes' | 'proofs'>;

function loadDebugProfile(): DebugProfile {
  const saved = sessionStorage.getItem(PROFILE_KEY);
  if (saved) {
    try {
      const profile: Partial<DebugProfile> | null = JSON.parse(saved);
      if (profile?.progress && Array.isArray(profile.seenScenes)) {
        return { progress: profile.progress, seenScenes: profile.seenScenes, proofs: profile.proofs };
      }
    } catch (error) {
      console.error('Could not read the debug profile', error);
    }
  }
  return { progress: {}, seenScenes: [] };
}

export function createDebugSession(language: Language, url: URL) {
  url.searchParams.delete('debug');
  const exitHref = `${url.pathname}${url.search}${url.hash}`;
  const programs = new Map<string, Program>();
  let profile = loadDebugProfile();
  const preferences = defaultProfilePreferences(language);
  const savedPreferences = sessionStorage.getItem(PREFERENCES_KEY);
  if (savedPreferences) {
    try { Object.assign(preferences, JSON.parse(savedPreferences)); }
    catch (error) { console.error('Could not read debug preferences', error); }
  }
  let autoSolution = true;

  function getSolution(level: LevelConfig, goal: 'standard' | 'speed' = 'standard') {
    if (goal === 'speed') return getFastestReference(level)?.instructions;
    const source = referencePrograms[level.id]?.[0];
    if (!source) return undefined;
    const parsed = parseProgramText(source, level.availableOps, level);
    return parsed.ok ? parsed.instructions : undefined;
  }

  function saveProfile(next: DebugProfile) {
    sessionStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    profile = next;
  }

  const session: CampaignSession = {
    selectLevel: async (id) => sessionStorage.setItem(SELECTED_LEVEL_KEY, id),
    loadPrograms: async (levelId) => [...programs.values()].filter((program) => program.levelId === levelId),
    saveProgram: async (program) => { programs.set(program.id, program); },
    saveProgress: async (levelId, result, completedAt, proof) => {
      if (!result.passed) return;
      const entry = recordCompletion(profile.progress[levelId], profile.proofs?.[levelId], result, completedAt, proof);
      saveProfile({
        ...profile,
        progress: { ...profile.progress, [levelId]: entry.progress },
        proofs: { ...profile.proofs, [levelId]: entry.proofs },
      });
      return entry;
    },
    saveSeenScene: async (levelId) => {
      if (profile.seenScenes.includes(levelId)) return;
      saveProfile({ ...profile, seenScenes: [...profile.seenScenes, levelId] });
    },
    savePreferences: async (change: Partial<ProfilePreferences>) => {
      Object.assign(preferences, change);
      sessionStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
    },
  };

  return {
    session,
    progress: profile.progress,
    proofs: profile.proofs,
    seenScenes: profile.seenScenes,
    preferences,
    selectedLevel: sessionStorage.getItem(SELECTED_LEVEL_KEY),
    exitHref,
    getSolution,
    getInitialInstructions: (level: LevelConfig) => autoSolution ? getSolution(level) : undefined,
    progressTitle: (language: Language) => debugMessages[language].progressTitle,
    setAutoSolution: (enabled: boolean) => { autoSolution = enabled; },
    resetProfile: (beforeReload: () => void) => {
      sessionStorage.removeItem(PROFILE_KEY);
      sessionStorage.removeItem(SELECTED_LEVEL_KEY);
      sessionStorage.removeItem(PREFERENCES_KEY);
      beforeReload();
      window.location.reload();
    },
  };
}
