<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity';
  import { onMount, tick } from 'svelte';
  import { asset, resolve } from '$app/paths';
  import { pushState, replaceState } from '$app/navigation';
  import { navigating } from '$app/state';
  import { version } from '../../package.json';
  import Seo from '#lib/components/Seo.svelte';
  import WelcomeScreen from '#lib/components/WelcomeScreen.svelte';
  import MessageCircle from '@lucide/svelte/icons/message-circle';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import Check from '@lucide/svelte/icons/check';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Maximize from '@lucide/svelte/icons/maximize';
  import Minimize from '@lucide/svelte/icons/minimize';
  import Rabbit from '@lucide/svelte/icons/rabbit';
  import ScrollText from '@lucide/svelte/icons/scroll-text';
  import Star from '@lucide/svelte/icons/star';
  import Turtle from '@lucide/svelte/icons/turtle';
  import UserRound from '@lucide/svelte/icons/user-round';
  import CommandGuide from '#lib/components/CommandGuide.svelte';
  import ChapterMotif from '#lib/components/ChapterMotif.svelte';
  import ControlReport from '#lib/components/ControlReport.svelte';
  import GoalStatus from '#lib/components/GoalStatus.svelte';
  import LanguageFlag from '#lib/components/LanguageFlag.svelte';
  import OfficeScene from '#lib/components/OfficeScene.svelte';
  import PlaybackSplitButton from '#lib/components/PlaybackSplitButton.svelte';
  import ProgramEditor from '#lib/components/ProgramEditor.svelte';
  import ProfileDialog from '#lib/components/ProfileDialog.svelte';
  import ResultDialog from '#lib/components/ResultDialog.svelte';
  import StoryDialog from '#lib/components/StoryDialog.svelte';
  import Walkthrough, { type WalkthroughStep } from '#lib/components/Walkthrough.svelte';
  import { campaignChapters, chapterFor } from '#lib/content/campaign';
  import { isCampaignLevelUnlocked, levels, levelText } from '#lib/content/levels';
  import { resolveLevel, withVisibleTest } from '#lib/content/rounds';
  import { firstFailure } from '#lib/content/runFeedback';
  import { getWalkthroughInstruction } from '#lib/content/walkthroughExercise';
  import { createInitialState, evaluate, step } from '#lib/core/interpreter';
  import { createId } from '#lib/createId';
  import { BreakpointGate, copyInstructions } from '#lib/core/breakpoints';
  import { buildPlayback, makePlaybackFrame, type PlaybackFrame } from '#lib/core/playback';
  import type { EvaluationResult, Instruction, Language, MachineState, OpCode, Program, SimulationEvent } from '#lib/core/types';
  import { t } from '#lib/content/i18n';
  import { createCampaignSession, type CampaignSession } from '#lib/persistence/campaignSession';
  import type { ProfileTransfer } from '#lib/persistence/profileTransfer';
  import { DEFAULT_STORY_VOICES_ENABLED, matchingProofs, mergeLevelProgress, PROFILE_CHANGES_CHANNEL, type LevelProgress, type LevelProofs, type PlayerProfile, type ProfileListEntry, type ProfilePreferences, type ProfileSummary, type SolutionProof } from '#lib/persistence/profiles';
  import { createProfile, deleteProfile, getLastProfile, importProfile, listProfiles, ProfileStorageError, readProfileForTransfer, selectProfile } from '#lib/persistence/storage';
  import type { WorkerVariant } from '#lib/persistence/workerPreference';
  import { playTone, unlockAudio } from '#lib/audio';
  import { readPlaybackSpeed, type PlaybackSpeed } from '#lib/playbackSpeed';

  const debugBuild = import.meta.env.DEV || import.meta.env.MODE === 'debug';

  type AppView = 'loading' | 'home' | 'game';
  type PlaybackStepLimit = 'visible' | 'hidden' | null;
  type WalkthroughPractice = {
    program: Program;
    savedPlayback: {
      history: PlaybackFrame[];
      position: number;
      result: EvaluationResult | null;
      stepLimit: PlaybackStepLimit;
    };
  };
  type StoryWindow =
    | { mode: 'prologue'; levelId: null; replay: boolean }
    | { mode: 'replay'; levelId: string }
    | { mode: 'advance'; levelId: string; nextIndex?: number };
  let selectedLevelIndex = 0;
  export let initialLanguage: Language = 'de';
  let language: Language = initialLanguage;
  let program: Program = createProgram(levels[0].id);
  let result: EvaluationResult | null = null;
  let events: SimulationEvent[] = [];
  let running = false;
  let paused = false;
  let playbackStepLimit: PlaybackStepLimit = null;
  let reducedMotion = false;
  let storyVoicesEnabled = DEFAULT_STORY_VOICES_ENABLED;
  let workerVariant: WorkerVariant = 'male';
  let workerHintSeen = false;
  let arrival = false;
  let progress: Record<string, LevelProgress> = {};
  let proofs: Record<string, LevelProofs> = {};
  let loadedRecord: keyof LevelProofs | null = null;
  let recordFeedbackTimer: ReturnType<typeof setTimeout>;
  let seenScenes: string[] = [];
  let storyWindow: StoryWindow | null = null;
  let unlockedLevels: boolean[] = [];
  let history: PlaybackFrame[] = [];
  let position = 0;
  let snapshot: PlaybackFrame | null = null;
  let rewindFrom: PlaybackFrame | null = null;
  let stepping = false;
  let frameEnds = new Map<number, number>();
  let playbackId = 0;
  let playbackSpeed: PlaybackSpeed = 1;
  let playbackTimeline: HTMLInputElement;
  let resultModal = false;
  let resultDialog: ResultDialog;
  let runButton: HTMLButtonElement | undefined;
  let stepButton: HTMLButtonElement;
  let resultTrigger: HTMLButtonElement | undefined;
  let advancingFromResult = false;
  let missionHeading: HTMLHeadingElement;
  let introducedCommands: OpCode[] = [];
  let showAssignmentIntro = false;
  let walkthroughPending = false;
  let walkthroughStep: WalkthroughStep | null = null;
  let walkthroughStepPlaybackId: number | null = null;
  let walkthroughPractice: WalkthroughPractice | null = null;
  let walkthroughHelp: HTMLButtonElement;
  let workspace: HTMLDivElement;
  let roundSeed = 0;
  let practiceRound: ReturnType<typeof resolveLevel> | null = null;
  let session: CampaignSession | null = null;
  let activeProfile: ProfileSummary | null = null;
  let profiles: ProfileListEntry[] = [];
  let profilesOpen = false;
  let profilesLoading = false;
  let profileLoadError = false;
  let startupFailed = false;
  let profileListRevision = 0;
  let profileButton: HTMLButtonElement;
  let profileChanges: BroadcastChannel | null = null;
  let mounted = false;
  let pendingSaves: (() => Promise<void>)[] = [];
  let saving: Promise<void> | null = null;
  let saveError = false;
  let selectingLevel = false;
  let levelSelectionRevision = 0;
  let programLoadRevision = 0;
  let loadingProgram = false;
  let retryProgramLoad: (() => void) | null = null;
  let appView: AppView = 'loading';
  let allowAllLevels = false;
  let debugPanel: typeof import('#lib/debug/session').DebugPanel | null = null;
  let debugTools: ReturnType<typeof import('#lib/debug/session').createDebugSession> | null = null;
  let activeInstructionId: string | null = null;
  const breakpointGate = new BreakpointGate();
  // Keep deleted instruction IDs until reload so undo can restore their marks.
  const sessionBreakpoints = new Map<string, Set<string>>();
  let breakpoints = new Set<string>();
  let levelRail: HTMLElement;
  let railHeading: HTMLDivElement;
  let railItems: HTMLDivElement;
  let levelRailCollapsed = false;
  let workflowPanel: HTMLDivElement;
  let programEditor: ProgramEditor;
  let sceneCard: HTMLDivElement;
  let cardHeight = 0;
  let viewportHeight = 0;
  let missionHeight = 0;
  let rightColumnHeight = 0;
  let footerHeight = 0;
  let followedScrollY: number | null = null;
  let workflowPosition: { x: number; y: number } | null = null;
  let workflowDrag: { pointerId: number; pointerX: number; pointerY: number; panelX: number; panelY: number } | null = null;

  $: levelConfig = levels[selectedLevelIndex];
  const narrowScreen = new MediaQuery('(max-width: 760px)');
  $: compactOffice = Boolean(level.warehouseGrid && narrowScreen.current);
  $: level = practiceRound ?? resolveLevel(levelConfig, roundSeed);
  $: walkthroughInstruction = getWalkthroughInstruction(level);
  $: walkthroughCommand = walkthroughInstruction?.op;
  $: displayLevel = levelText(level, language);
  $: chapter = chapterFor(level.id);
  $: completedLevels = Object.keys(progress);
  $: currentProgress = progress[level.id];
  $: records = matchingProofs(currentProgress, proofs[level.id]);
  $: recordLoadingDisabled = loadingProgram || selectingLevel || Boolean(retryProgramLoad) || stepping || Boolean(walkthroughPractice);
  $: speedTestRunCount = level.testCases.filter(({ benchmark }) => benchmark !== false).length;
  $: availableStoryIds = debugBuild && debugTools ? levels.map(({ id }) => id) : completedLevels;
  $: unlockedLevels = levels.map((_, index) => isLevelUnlocked(index, completedLevels, allowAllLevels));
  $: activeProgram = walkthroughPractice?.program ?? program;
  $: breakpointKey = JSON.stringify([activeProfile?.id, activeProgram.levelId]);
  $: breakpoints = sessionBreakpoints.get(breakpointKey) ?? new Set<string>();
  $: haltedInstructionId = paused && breakpointGate.stoppedAt && breakpoints.has(breakpointGate.stoppedAt)
    ? breakpointGate.stoppedAt : null;
  $: hasNext = hasNextInstruction(activeProgram, history[position]?.state);
  $: canResumeFromPosition = position > 0 && hasNext;
  $: canStep = (!running || paused) && !stepping && hasNext && !loadingProgram && !retryProgramLoad;
  $: failure = result && !result.passed ? firstFailure(language, level, result.runs) : null;
  $: walkthroughInvitation = walkthroughPending && selectedLevelIndex === 0 && appView === 'game'
    && !profilesOpen && !storyWindow && !selectingLevel && !loadingProgram && !retryProgramLoad && !resultModal;
  $: workerHintEligible = appView === 'game' && selectedLevelIndex === 0 && !selectingLevel
    && !storyWindow && !showAssignmentIntro && !resultModal && !profilesOpen
    && !walkthroughPending && !walkthroughStep;
  $: if (storyWindow || profilesOpen || resultModal) closeWalkthrough();
  $: if (mounted) {
    document.documentElement.lang = language;
    const url = gameUrl(language);
    if (url.pathname !== location.pathname) replaceState(url, {});
  }

  function clampWorkflowPosition(x: number, y: number) {
    const bounds = workflowPanel.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(x, window.innerWidth - bounds.width)),
      y: Math.max(0, Math.min(y, window.innerHeight - bounds.height))
    };
  }

  function saveWorkflowPosition() {
    saveProfilePreferences({ workflowPosition });
  }

  function hasNextInstruction(current: Program, state: MachineState | undefined) {
    const instruction = current.instructions[state?.pc ?? 0];
    if (!instruction) return false;
    if (!state) return true;
    return state.status === 'running';
  }

  onMount(() => {
    mounted = true;
    syncFullscreen();
    const keepWorkflowInViewport = () => {
      if (!workflowPosition || !workflowPanel || window.matchMedia('(max-width: 760px)').matches) return;
      const clamped = clampWorkflowPosition(workflowPosition.x, workflowPosition.y);
      if (clamped.x !== workflowPosition.x || clamped.y !== workflowPosition.y) {
        workflowPosition = clamped;
        saveWorkflowPosition();
      }
    };
    window.addEventListener('resize', keepWorkflowInViewport);
    const checkProfiles = () => {
      if (activeProfile || profilesOpen) void refreshProfiles(false);
    };
    const cleanup = () => {
      clearTimeout(recordFeedbackTimer);
      mounted = false;
      window.removeEventListener('resize', keepWorkflowInViewport);
      window.removeEventListener('focus', checkProfiles);
      profileChanges?.close();
    };
    if (debugBuild) {
      const url = new URL(window.location.href);
      if (url.searchParams.get('debug') === '1') {
        void import('#lib/debug/session').then(({ DebugPanel, createDebugSession }) => {
          if (!mounted) return;
          debugTools = createDebugSession(language, url);
          session = debugTools.session;
          progress = debugTools.progress;
          proofs = debugTools.proofs ?? {};
          seenScenes = debugTools.seenScenes;
          allowAllLevels = true;
          debugPanel = DebugPanel;
          initializeSession(debugTools.selectedLevel, debugTools.preferences);
        }, (error) => {
          console.error('Could not load debug tools', error);
          if (mounted) startProfiles();
        });
        return cleanup;
      }
    }
    startProfiles();
    return cleanup;

    function startProfiles() {
      if (typeof BroadcastChannel !== 'undefined') {
        profileChanges = new BroadcastChannel(PROFILE_CHANGES_CHANNEL);
        profileChanges.onmessage = checkProfiles;
      }
      window.addEventListener('focus', checkProfiles);
      void startLastProfile();
    }
  });

  async function startLastProfile() {
    appView = 'loading';
    try {
      const profile = await getLastProfile();
      if (!mounted) return;
      startupFailed = false;
      if (profile) await activateProfile(profile);
      else appView = 'home';
    } catch (error) {
      if (!mounted) return;
      console.error('Could not open profile storage', error);
      startupFailed = true;
      appView = 'home';
    }
  }

  function openProfiles() {
    profilesOpen = true;
    void refreshProfiles(true);
  }

  async function refreshProfiles(showLoading: boolean) {
    const revision = ++profileListRevision;
    if (showLoading) profilesLoading = true;
    try {
      const latest = await listProfiles();
      if (!mounted || revision !== profileListRevision) return;
      profileLoadError = false;
      updateProfiles(latest);
    } catch (error) {
      if (!mounted || revision !== profileListRevision) return;
      console.error('Could not list profiles', error);
      if (profilesOpen) profileLoadError = true;
    } finally {
      if (mounted && revision === profileListRevision) profilesLoading = false;
    }
  }

  function updateProfiles(latest: ProfileListEntry[]) {
    const lastProfileRemoved = profiles.length > 0 && latest.length === 0;
    profiles = latest;
    if (activeProfile && !profiles.some(({ id }) => id === activeProfile?.id)) {
      clearSession();
      profilesOpen = profiles.length > 0;
    } else if (lastProfileRemoved) profilesOpen = false;
  }

  async function closeProfiles() {
    profilesOpen = false;
    await tick();
    if (!activeProfile || profilesOpen) return;
    profileButton?.focus({ preventScroll: true });
    void showResultWhenReady();
  }

  function clearSession() {
    clearRecordFeedback();
    closeWalkthrough();
    resetRun();
    activeProfile = null;
    session = null;
    appView = 'home';
    progress = {};
    proofs = {};
    seenScenes = [];
    selectedLevelIndex = 0;
    roundSeed = 0;
    practiceRound = null;
    program = createProgram(levels[0].id);
    storyWindow = null;
    showAssignmentIntro = false;
    introducedCommands = [];
    walkthroughPending = false;
    resultTrigger = undefined;
    advancingFromResult = false;
    workflowDrag = null;
    arrival = false;
    pendingSaves = [];
    saving = null;
    saveError = false;
    selectingLevel = false;
    levelSelectionRevision += 1;
    programLoadRevision += 1;
    loadingProgram = false;
    retryProgramLoad = null;
  }

  async function activateProfile(profile: PlayerProfile) {
    if (profile.id === activeProfile?.id) {
      await closeProfiles();
      return;
    }
    clearSession();
    appView = 'loading';
    profilesOpen = false;
    await tick();
    if (!mounted) return;
    activeProfile = { id: profile.id, name: profile.name };
    proofs = profile.proofs ?? {};
    progress = Object.fromEntries(Object.entries(profile.progress).map(([id, entry]) => {
      const bestSize = entry.bestSize ?? profile.proofs?.[id]?.size?.instructions.length;
      return [id, bestSize === undefined ? entry : { ...entry, bestSize }];
    }));
    seenScenes = profile.seenScenes;
    session = createCampaignSession(profile.id);
    initializeSession(profile.selectedLevelId, profile.preferences);
    void refreshProfiles(false);
    await tick();
    const hasIntroduction = showAssignmentIntro && (introducedCommands.length > 0 || levelConfig.introHint);
    if (!storyWindow && !hasIntroduction && !profilesOpen && !walkthroughInvitation) missionHeading?.focus({ preventScroll: true });
  }

  async function createAndActivateProfile(name: string, profileLanguage: Language) {
    await finishPendingSaves();
    const profile = await createProfile(name, profileLanguage);
    if (!mounted) return;
    profileChanges?.postMessage('profiles-changed');
    await activateProfile(profile);
  }

  async function selectAndActivateProfile(id: string) {
    await finishPendingSaves();
    await activateProfile(await selectProfile(id));
  }

  async function snapshotProfile(id: string) {
    if (activeProfile?.id === id) await finishPendingSaves();
    return readProfileForTransfer(id);
  }

  async function addImportedProfile(name: string, transfer: ProfileTransfer) {
    const profile = await importProfile(name, transfer);
    if (mounted) {
      profiles = [...profiles, profile];
      profileChanges?.postMessage('profiles-changed');
      void refreshProfiles(false);
    }
    return profile.id;
  }

  async function removeProfile(id: string) {
    await deleteProfile(id);
    profileListRevision += 1;
    profilesLoading = false;
    updateProfiles(profiles.filter((profile) => profile.id !== id));
    if (mounted) profileChanges?.postMessage('profiles-changed');
    void refreshProfiles(false);
  }

  function queueSave(write: () => Promise<void>) {
    pendingSaves.push(write);
    if (!saveError) void flushSaves();
  }

  function flushSaves() {
    if (saving) return saving;
    const owner = session;
    const queue = pendingSaves;
    const operation = drain();
    saving = operation;
    void operation.then(() => {
      if (saving === operation) saving = null;
    });
    return operation;

    async function drain() {
      while (queue.length && session === owner) {
        try {
          await queue[0]();
          queue.shift();
        } catch (error) {
          if (session === owner) {
            saveError = true;
            if (error instanceof ProfileStorageError && error.code === 'missing-profile') void refreshProfiles(false);
            else console.error('Could not save profile data', error);
          }
          return;
        }
      }
      if (session === owner) saveError = false;
    }
  }

  async function finishPendingSaves() {
    await flushSaves();
    if (saveError) throw new Error('Pending profile data could not be saved');
  }

  function saveProfilePreferences(preferences: Partial<ProfilePreferences>) {
    const owner = session;
    if (owner) queueSave(() => owner.savePreferences(preferences));
  }

  function startWorkflowDrag(event: PointerEvent) {
    if (window.matchMedia('(max-width: 760px)').matches) return;
    event.preventDefault();
    const bounds = workflowPanel.getBoundingClientRect();
    workflowPosition = { x: bounds.left, y: bounds.top };
    workflowDrag = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      panelX: bounds.left,
      panelY: bounds.top
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveWorkflowPanel(event: PointerEvent) {
    if (!workflowDrag || event.pointerId !== workflowDrag.pointerId) return;
    workflowPosition = clampWorkflowPosition(
      workflowDrag.panelX + event.clientX - workflowDrag.pointerX,
      workflowDrag.panelY + event.clientY - workflowDrag.pointerY
    );
  }

  function stopWorkflowDrag(event: PointerEvent) {
    if (workflowDrag?.pointerId !== event.pointerId) return;
    workflowDrag = null;
    const handle = event.currentTarget as HTMLElement;
    if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    saveWorkflowPosition();
  }

  function nudgeWorkflowPanel(event: KeyboardEvent) {
    if (window.matchMedia('(max-width: 760px)').matches) return;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const bounds = workflowPanel.getBoundingClientRect();
    const current = workflowPosition ?? { x: bounds.left, y: bounds.top };
    const offset = event.shiftKey ? 48 : 16;
    workflowPosition = clampWorkflowPosition(
      current.x + (event.key === 'ArrowLeft' ? -offset : event.key === 'ArrowRight' ? offset : 0),
      current.y + (event.key === 'ArrowUp' ? -offset : event.key === 'ArrowDown' ? offset : 0)
    );
    saveWorkflowPosition();
  }

  function toggleLevelRail() {
    levelRailCollapsed = !levelRailCollapsed;
    void tick().then(revealCurrentLevel);
    saveProfilePreferences({ levelRailCollapsed });
  }

  function initializeSession(savedLevelId: string | null, preferences: ProfilePreferences) {
    language = preferences.language;
    reducedMotion = preferences.reducedMotion;
    storyVoicesEnabled = preferences.storyVoicesEnabled ?? DEFAULT_STORY_VOICES_ENABLED;
    workerVariant = preferences.workerVariant === 'female' ? 'female' : 'male';
    workerHintSeen = preferences.workerHintSeen;
    walkthroughPending = preferences.walkthroughPending === true && activeProfile !== null;
    playbackSpeed = readPlaybackSpeed(String(preferences.playbackSpeed));
    workflowPosition = preferences.workflowPosition;
    levelRailCollapsed = preferences.levelRailCollapsed ?? window.matchMedia('(max-width: 900px)').matches;
    const completed = Object.keys(progress);
    const index = levels.findIndex(({ id }) => id === savedLevelId);
    const resuming = index >= 0 && isLevelUnlocked(index, completed, allowAllLevels);
    appView = 'game';
    if (!(debugBuild && debugTools) && !resuming && completed.length === 0) {
      storyWindow = { mode: 'prologue', levelId: null, replay: false };
      return;
    }
    changeLevel(resuming ? index : 0, !resuming, !resuming);
  }

  async function restorePrograms(owner: CampaignSession, initialProgram: Program, revision: number) {
    loadingProgram = true;
    retryProgramLoad = null;
    try {
      await finishPendingSaves();
      if (session !== owner || revision !== programLoadRevision || !mounted) return;
      const stored = (await owner.loadPrograms(initialProgram.levelId)).sort((a, b) => b.updatedAt - a.updatedAt);
      if (session !== owner || revision !== programLoadRevision || !mounted) return;
      if (stored[0] && program === initialProgram) program = stored[0];
    } catch (error) {
      if (session !== owner || revision !== programLoadRevision || !mounted) return;
      if (error instanceof ProfileStorageError && error.code === 'missing-profile') void refreshProfiles(false);
      else console.error('Could not restore programs', error);
      retryProgramLoad = () => { void restorePrograms(owner, initialProgram, revision); };
    } finally {
      if (session === owner && revision === programLoadRevision && mounted) loadingProgram = false;
    }
    await tick();
    if (revision === programLoadRevision && workflowPosition && workflowPanel && !window.matchMedia('(max-width: 760px)').matches) {
      workflowPosition = clampWorkflowPosition(workflowPosition.x, workflowPosition.y);
    }
  }

  function randomSeed() {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }

  function useTestData() {
    const index = failure?.failedTestIndex;
    if (index === undefined) return;
    practiceRound = withVisibleTest(level, index);
    resetRun();
    void restorePlaybackFocus();
  }

  function newPackages() {
    if (!levelConfig.testPlan) return;
    const previous = level.testCases[0].input;
    let seed = randomSeed();
    for (let attempt = 0; attempt < 20; attempt++) {
      const input = resolveLevel(levelConfig, seed).testCases[0].input;
      if (input.length !== previous.length || input.some((value, index) => value !== previous[index])) break;
      seed = randomSeed();
    }
    resetRun();
    practiceRound = null;
    roundSeed = seed;
  }

  function createProgram(levelId: string): Program {
    return { id: createId(), levelId, instructions: [], updatedAt: Date.now() };
  }

  function isLevelUnlocked(index: number, completed: string[], allowAll: boolean) {
    return (debugBuild && allowAll) || isCampaignLevelUnlocked(index, completed);
  }

  function setLevelAccess(enabled: boolean) {
    allowAllLevels = enabled;
    if (isLevelUnlocked(selectedLevelIndex, completedLevels, enabled)) return;
    changeLevel(0);
  }

  function changeLevel(index: number, introduceCommands = true, persistSelection = true) {
    const owner = session;
    if (!owner || !isLevelUnlocked(index, Object.keys(progress), allowAllLevels)) return;
    closeWalkthrough();
    const levelId = levels[index].id;
    resetRun();
    const selection = ++levelSelectionRevision;
    if (!persistSelection) {
      show(owner);
      return;
    }

    selectingLevel = true;
    queueSave(async () => {
      await owner.selectLevel(levelId);
      if (session === owner && selection === levelSelectionRevision) show(owner);
    });

    function show(current: CampaignSession) {
      selectingLevel = false;
      if (index !== 0) arrival = false;
      selectedLevelIndex = index;
      showLevel(current, index, introduceCommands);
      void focusNextMission();
    }
  }

  function showLevel(owner: CampaignSession, index: number, introduceCommands: boolean) {
    clearRecordFeedback();
    const levelId = levels[index].id;
    showAssignmentIntro = introduceCommands && ((debugBuild && debugTools !== null) || !Object.hasOwn(progress, levelId));
    introducedCommands = showAssignmentIntro ? levels[index].unlocks : [];
    practiceRound = null;
    roundSeed = levels[index].testPlan ? randomSeed() : 0;
    const initial = createProgram(levelId);
    const instructions = debugBuild ? debugTools?.getInitialInstructions(levels[index]) : undefined;
    const revision = ++programLoadRevision;
    loadingProgram = false;
    retryProgramLoad = null;
    program = instructions ? { ...initial, instructions } : initial;
    if (!instructions) void restorePrograms(owner, initial, revision);
    void tick().then(() => {
      if (revision !== programLoadRevision) return;
      revealCurrentLevel();
    });
  }

  function revealCurrentLevel() {
    clipRailItems();
    const current = levelRail?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!current) return;
    const behavior = reducedMotion ? 'auto' : 'smooth';
    if (narrowScreen.current) {
      // Center the entire level including its replay button without scrolling the page.
      const rail = railItems.getBoundingClientRect();
      const item = (current.closest('.level-row') ?? current).getBoundingClientRect();
      railItems.scrollBy({ left: item.left - rail.left + (item.width - rail.width) / 2, behavior });
      return;
    }
    const rail = levelRail.getBoundingClientRect();
    const visibleTop = rail.top + railHeading.offsetHeight;
    const item = current.getBoundingClientRect();
    levelRail.scrollBy({
      top: item.bottom > rail.bottom ? item.bottom - rail.bottom : Math.min(0, item.top - visibleTop),
      behavior
    });
  }

  function updateProgram(next: Program) {
    clearRecordFeedback();
    if (next.instructions !== activeProgram.instructions) {
      if (walkthroughStep === 'handoff' && !walkthroughPractice) closeWalkthrough();
      resetRun();
    }
    if (walkthroughCommand && (walkthroughStep === 'insert' || walkthroughStep === 'execute')) {
      walkthroughStep = next.instructions[0]?.op === walkthroughCommand ? 'execute' : 'insert';
    }
    if (walkthroughPractice) {
      walkthroughPractice.program = next;
      return;
    }
    program = next;
    const owner = session;
    if (owner) queueSave(() => owner.saveProgram(next));
  }

  function applySource(instructions: Instruction[], comments: Program['comments'] = [], memoryNames: Program['memoryNames'] = {}) {
    const previousComments = activeProgram.comments ?? [];
    updateProgram({
      ...activeProgram,
      instructions,
      comments,
      memoryNames,
      editHistory: {
        undo: [...(activeProgram.editHistory?.undo ?? []), { instructions: activeProgram.instructions, comments: previousComments, memoryNames: activeProgram.memoryNames }],
        redo: [],
      },
      updatedAt: Date.now(),
    });
  }

  function clearRecordFeedback() {
    clearTimeout(recordFeedbackTimer);
    loadedRecord = null;
  }

  function loadRecord(goal: keyof LevelProofs, proof: SolutionProof) {
    const { instructions, comments } = copyInstructions(proof.instructions, proof.comments);
    applySource(instructions, comments, structuredClone(proof.memoryNames));
    loadedRecord = goal;
    recordFeedbackTimer = setTimeout(clearRecordFeedback, 2500);
  }

  function setMemoryName(address: number, name: string) {
    if ((activeProgram.memoryNames?.[address] ?? '') === name) return;
    const memoryNames = { ...activeProgram.memoryNames };
    if (name) memoryNames[address] = name;
    else delete memoryNames[address];
    applySource(activeProgram.instructions, activeProgram.comments, memoryNames);
  }

  function toggleBreakpoint(id: string) {
    const next = new Set(breakpoints);
    if (next.has(id)) {
      next.delete(id);
      if (breakpointGate.stoppedAt === id) {
        breakpointGate.reset();
        activeInstructionId = null;
      }
    } else {
      next.add(id);
    }
    sessionBreakpoints.set(breakpointKey, next);
    breakpoints = next;
  }

  function stopBeforeInstruction(id: string) {
    if (!running || !breakpointGate.stopBefore(id, breakpoints)) return false;
    paused = true;
    activeInstructionId = id;
    void tick().then(() => {
      if (breakpointGate.stoppedAt === id) programEditor?.revealBreakpoint();
    });
    return true;
  }

  function runProgram() {
    closeWalkthrough();
    if (canResumeFromPosition) seekTo(position);
    else resetRun();
    playTone('run');
    running = true;
    const visibleCase = level.testCases[0];
    const playback = buildPlayback(program, visibleCase.input, visibleCase.expectedOutput, position, level);
    history = playback.frames;
    frameEnds = playback.frameEnds;
    events = playback.events;
    const stepLimitCase = evaluateCurrentProgram().runs.findIndex(({ error }) => error?.code === 'step-limit');
    if (stepLimitCase === 0 && playbackStepLimit !== 'visible') paused = true;
    playbackStepLimit = stepLimitCase < 0 ? null : stepLimitCase === 0 ? 'visible' : 'hidden';
  }

  function handlePlaybackAction() {
    if (!running || paused) void followPlayback();
    if (running) paused = !paused;
    else {
      resultTrigger = runButton;
      runProgram();
    }
  }

  function evaluateCurrentProgram() {
    result = evaluate(program, level);
    return result;
  }

  async function finishPlayback(id: number) {
    if (id !== playbackId) return;
    const finishedStepping = stepping
      && !rewindFrom
      && !hasNextInstruction(activeProgram, history[position]?.state);
    stepping = false;
    rewindFrom = null;
    if (id === walkthroughStepPlaybackId) {
      walkthroughStepPlaybackId = null;
      if (walkthroughStep === 'execute') walkthroughStep = 'handoff';
      return;
    }
    if (walkthroughPractice) return;
    if (finishedStepping) evaluateCurrentProgram();
    if ((!running && !finishedStepping) || !result) return;
    const evaluation = result;
    running = false;
    paused = false;
    if (evaluation.passed) {
      const owner = session;
      const { id: levelId } = level;
      const completedAt = Date.now();
      const { instructions, comments, memoryNames } = program;
      const proof = { seed: roundSeed, instructions, comments, memoryNames };
      progress = { ...progress, [levelId]: mergeLevelProgress(progress[levelId], evaluation, completedAt) };
      if (owner) queueSave(async () => {
        const saved = await owner.saveProgress(levelId, evaluation, completedAt, proof);
        if (saved && session === owner) {
          proofs = { ...proofs, [levelId]: saved.proofs };
          progress = { ...progress, [levelId]: mergeLevelProgress(saved.progress, progress[levelId] ?? saved.progress, completedAt) };
        }
      });
      await flushSaves();
      if (id !== playbackId || result !== evaluation) return;
    }
    resultModal = true;
    playTone(evaluation.passed ? 'success' : 'failure');
    void showResultWhenReady();
  }

  function trackPlayback(eventCount: number) {
    const frame = frameEnds.get(eventCount);
    if (running && frame !== undefined) position = frame;
  }

  function pauseTracking() {
    followedScrollY = null;
  }

  function checkManualScroll() {
    clipRailItems();
    if (followedScrollY !== null && window.scrollY !== followedScrollY) pauseTracking();
  }

  function clipRailItems() {
    if (!railItems || !railHeading || narrowScreen.current) return;
    // Keep the page gradient visible while the sticky heading covers the list.
    const overlap = railHeading.getBoundingClientRect().bottom - railItems.getBoundingClientRect().top;
    railItems.style.setProperty('--rail-overlap', `${Math.max(0, Math.ceil(overlap))}px`);
  }

  async function followPlayback() {
    if (!window.matchMedia('(min-width: 1181px)').matches || walkthroughStep !== null) return;
    followedScrollY = window.scrollY;
    await tick();
    if (followedScrollY === null) return;
    const card = sceneCard.getBoundingClientRect();
    if (card.bottom > window.innerHeight && card.height <= window.innerHeight) {
      window.scrollBy(0, card.bottom - window.innerHeight + 12);
      followedScrollY = window.scrollY;
    }
  }

  async function highlightInstruction(instructionId: string) {
    activeInstructionId = instructionId;
    await tick();
    if (followedScrollY === null || !window.matchMedia('(min-width: 1181px)').matches) return;
    programEditor?.revealCurrentInstruction();
    followedScrollY = window.scrollY;
  }

  function stepProgram() {
    if (!canStep) return;
    void followPlayback();
    resultTrigger = stepButton;
    if (paused) seekTo(position);
    playTone('step');
    const current = history[position] ?? makePlaybackFrame(createInitialState(level.testCases[0].input, level), [], null);
    const next = history[position + 1];
    if (next) {
      events = [...events, ...next.events];
    } else {
      const executed = step(activeProgram, current.state);
      const frame = makePlaybackFrame(executed.state, executed.events, current.target);
      history = [...(history.length ? history : [current]), frame];
      events = [...events, ...frame.events];
    }
    position += 1;
    if (walkthroughStep === 'execute' && walkthroughCommand && activeProgram.instructions[current.state.pc]?.op === walkthroughCommand
      && history[position].state.status !== 'failed') walkthroughStepPlaybackId = playbackId;
    stepping = true;
    result = null;
  }

  function seek(event: Event) {
    seekTo((event.currentTarget as HTMLInputElement).valueAsNumber);
  }

  function stepBack() {
    if (position === 0 || stepping) return;
    seekTo(position - 1, history[position]);
  }

  function showFinalState() {
    seekTo(history.length - 1);
    playbackTimeline.focus();
  }

  function seekTo(index: number, rewind: PlaybackFrame | null = null) {
    const frame = history[index];
    if (!frame) return;
    breakpointGate.reset();
    position = index;
    running = false;
    paused = false;
    stepping = rewind !== null;
    rewindFrom = rewind;
    hideResultModal();
    snapshot = frame;
    activeInstructionId = frame.events.find((event) => event.type === 'instructionExecuted')?.instructionId ?? null;
    events = [];
    playbackId += 1;
  }

  function resetRun() {
    breakpointGate.reset();
    if (walkthroughPractice && walkthroughStep === 'handoff') walkthroughStep = 'execute';
    running = false;
    paused = false;
    playbackStepLimit = null;
    stepping = false;
    rewindFrom = null;
    walkthroughStepPlaybackId = null;
    events = [];
    result = null;
    history = [];
    position = 0;
    snapshot = null;
    activeInstructionId = null;
    frameEnds = new Map();
    hideResultModal();
    playbackId += 1;
  }

  let fullscreen = false;
  let fullscreenEnabled = false;

  function syncFullscreen() {
    fullscreen = Boolean(document.fullscreenElement);
    fullscreenEnabled = Boolean(document.fullscreenEnabled);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch (error) {
      console.warn('Fullscreen change failed', error);
      syncFullscreen();
    }
  }

  function toggleMotion() {
    reducedMotion = !reducedMotion;
    saveProfilePreferences({ reducedMotion });
  }

  function setStoryVoices(enabled: boolean) {
    storyVoicesEnabled = enabled;
    saveProfilePreferences({ storyVoicesEnabled });
  }

  function unlockStoryAudio(event: Event) {
    if (event.target instanceof Element && event.target.closest('a')) return;
    if (event.isTrusted && storyVoicesEnabled) unlockAudio();
  }

  function toggleWorkerVariant() {
    workerVariant = workerVariant === 'male' ? 'female' : 'male';
    saveProfilePreferences({ workerVariant });
  }

  function markWorkerHintSeen() {
    workerHintSeen = true;
    saveProfilePreferences({ workerHintSeen });
  }

  function toggleWorkerHintSeen() {
    workerHintSeen = !workerHintSeen;
    saveProfilePreferences({ workerHintSeen });
  }

  function changePlaybackSpeed(speed: PlaybackSpeed) {
    playbackSpeed = speed;
    saveProfilePreferences({ playbackSpeed });
  }

  function gameUrl(target: Language) {
    const url = new URL(location.href);
    url.pathname = target === 'de' ? resolve('/') : resolve('/en') + '/';
    return url;
  }

  function toggleLanguage(event: MouseEvent) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    language = language === 'de' ? 'en' : 'de';
    pushState(gameUrl(language), {});
    saveProfilePreferences({ language });
  }

  function restoreLanguage() {
    const path = location.pathname;
    if (path !== gameUrl('de').pathname && path !== gameUrl('en').pathname) return;
    const target = path === gameUrl('en').pathname ? 'en' : 'de';
    if (target === language) return;
    language = target;
    saveProfilePreferences({ language });
  }

  async function showResultWhenReady() {
    await tick();
    if (profilesOpen || !resultModal || !resultDialog || document.querySelector('dialog:modal')) return;
    resultDialog.showModal();
  }

  function hideResultModal() {
    resultModal = false;
  }

  async function restorePlaybackFocus() {
    await tick();
    const target = resultTrigger?.isConnected && !resultTrigger.disabled ? resultTrigger : runButton;
    target?.focus();
  }

  function closeResultModal() {
    hideResultModal();
    void restorePlaybackFocus();
  }

  function openTransition(nextIndex?: number) {
    hideResultModal();
    if (running || stepping) resetRun();
    storyWindow = { mode: 'advance', levelId: level.id, nextIndex };
  }

  function chooseLevel(index: number) {
    if (index === selectedLevelIndex + 1
      && completedLevels.includes(level.id) && !seenScenes.includes(level.id)) {
      openTransition(index);
    } else {
      changeLevel(index);
    }
  }

  function goToNextLevel() {
    advancingFromResult = true;
    hideResultModal();
    if (selectedLevelIndex === levels.length - 1) {
      openTransition();
    } else {
      chooseLevel(selectedLevelIndex + 1);
    }
    void focusNextMission();
  }

  async function focusNextMission() {
    await tick();
    if (!advancingFromResult || selectingLevel || storyWindow || (showAssignmentIntro && (introducedCommands.length || levelConfig.introHint))) return;
    advancingFromResult = false;
    missionHeading.focus();
  }

  function dismissAssignmentIntro() {
    introducedCommands = [];
    showAssignmentIntro = false;
    void focusNextMission();
  }

  function rememberWalkthroughChoice() {
    if (!walkthroughPending) return;
    walkthroughPending = false;
    saveProfilePreferences({ walkthroughPending: false });
  }

  function startWalkthrough() {
    if (walkthroughStep) return;
    rememberWalkthroughChoice();
    introducedCommands = [];
    showAssignmentIntro = false;
    walkthroughStep = 'orientation';
  }

  function closeWalkthrough() {
    walkthroughStep = null;
    if (!walkthroughPractice) return;
    const { savedPlayback } = walkthroughPractice;
    walkthroughPractice = null;
    resetRun();
    history = savedPlayback.history;
    result = savedPlayback.result;
    playbackStepLimit = savedPlayback.stepLimit;
    if (history.length) seekTo(savedPlayback.position);
  }

  async function leaveWalkthrough(finished = false) {
    closeWalkthrough();
    await tick();
    const anchor = selectedLevelIndex === 0 ? 'output' : walkthroughCommand;
    const command = finished && anchor ? workspace?.querySelector<HTMLElement>(`[data-walkthrough-anchor="${anchor}"]`) : null;
    (command ?? walkthroughHelp)?.focus();
  }

  function skipWalkthroughInvitation() {
    rememberWalkthroughChoice();
    introducedCommands = levels[0].unlocks;
    showAssignmentIntro = true;
  }

  function advanceWalkthrough() {
    if (walkthroughStep === 'orientation') {
      walkthroughStep = 'belts';
    } else if (walkthroughStep === 'belts') {
      walkthroughStep = 'goal';
    } else if (walkthroughStep === 'goal') {
      const { instructions, comments, editHistory } = program;
      if (selectedLevelIndex !== 0 || instructions.length || comments?.length || editHistory?.undo?.length || editHistory?.redo?.length) {
        walkthroughPractice = {
          program: createProgram(level.id),
          savedPlayback: { history, position, result, stepLimit: playbackStepLimit },
        };
        resetRun();
      }
      walkthroughStep = 'insert';
    } else if (walkthroughStep === 'insert' && !walkthroughCommand) {
      walkthroughStep = 'execute';
    } else if (walkthroughStep === 'execute' && !walkthroughCommand) {
      walkthroughStep = 'handoff';
    } else if (walkthroughStep === 'handoff') {
      void leaveWalkthrough(true);
    }
  }

  function closeStory() {
    storyWindow = null;
    if (advancingFromResult) {
      advancingFromResult = false;
      void restorePlaybackFocus();
    }
  }

  function acknowledgeScene() {
    if (storyWindow?.mode === 'prologue' && !storyWindow.replay) {
      storyWindow = null;
      arrival = true;
      changeLevel(0);
      return;
    }
    if (storyWindow?.mode !== 'advance') return;
    const { levelId, nextIndex } = storyWindow;
    seenScenes = [...new Set([...seenScenes, levelId])];
    const owner = session;
    if (owner) queueSave(() => owner.saveSeenScene(levelId));
    if (nextIndex === undefined) {
      closeStory();
    } else {
      storyWindow = null;
      changeLevel(nextIndex);
      void focusNextMission();
    }
  }
</script>

<svelte:document on:fullscreenchange={syncFullscreen} />
<svelte:window bind:innerHeight={viewportHeight} on:click={unlockStoryAudio} on:popstate={restoreLanguage}
  on:resize={clipRailItems} on:scroll={checkManualScroll} on:wheel={pauseTracking} on:touchmove={pauseTracking} />

<Seo {language} />

<svelte:head>
  <link rel="manifest" data-testid="app-manifest" href={asset(language === 'de' ? 'manifest.webmanifest' : 'manifest.en.webmanifest')} />
</svelte:head>

<main class="app-shell" class:entry={appView !== 'game'} data-testid="app" lang={language}>
  <header class="topbar">
    <div class="brand-lockup">
      <img class="brand-mark" data-testid="brand-logo" src={asset('office-zero-logo.png')} width="46" height="46" alt="" />
      <div><strong>OFFICE ZERO</strong><small>{t(language, 'brandSubtitle')}</small></div>
    </div>
    <div class="top-actions">
      {#if appView === 'game'}
        <div class="header-level">
          <span class="status-pill">
            <span class="status-dot" aria-hidden="true"></span>
            <span class="header-level-name" data-testid="header-level-name" title={displayLevel.title}>
              {String(level.order).padStart(2, '0')} · {displayLevel.title}
            </span>
          </span>
          {#if activeProfile}
            <button type="button" class="text-button" data-testid="walkthrough-help" bind:this={walkthroughHelp}
              disabled={loadingProgram || selectingLevel || Boolean(retryProgramLoad) || running || stepping}
              on:click={startWalkthrough}>
              {t(language, 'walkthrough.help')}
              <BookOpen size={16} aria-hidden="true" />
            </button>
          {/if}
        </div>
      {/if}
      {#if activeProfile}
        <button type="button" class="text-button profile-toggle" bind:this={profileButton} data-testid="open-profiles"
          data-profile-name={activeProfile.name} aria-haspopup="dialog" aria-label={t(language, 'profiles.open', { name: activeProfile.name })}
          title={t(language, 'profiles.open', { name: activeProfile.name })} on:click={openProfiles}>
          <UserRound size={17} aria-hidden="true" />
          <span>{activeProfile.name}</span>
        </button>
      {/if}
      {#if appView === 'game'}
      <button
        type="button"
        class="icon-button header-toggle motion-toggle"
        aria-label={t(language, 'reduceMotion')}
        aria-pressed={reducedMotion}
        title={t(language, reducedMotion ? 'enableMotion' : 'reduceMotion')}
        on:click={toggleMotion}
      >
        {#if reducedMotion}
          <Turtle size={18} aria-hidden="true" />
        {:else}
          <Rabbit size={18} aria-hidden="true" />
        {/if}
      </button>
      {#if fullscreenEnabled}
        <button
          type="button"
          class="icon-button header-toggle"
          data-testid="toggle-fullscreen"
          aria-label={t(language, fullscreen ? 'exitFullscreen' : 'enterFullscreen')}
          title={t(language, fullscreen ? 'exitFullscreen' : 'enterFullscreen')}
          on:click={toggleFullscreen}
        >
          {#if fullscreen}
            <Minimize size={18} aria-hidden="true" />
          {:else}
            <Maximize size={18} aria-hidden="true" />
          {/if}
        </button>
      {/if}
      {/if}
      <a
        href={language === 'de' ? resolve('/en') + '/' : resolve('/')}
        class="text-button language-toggle"
        data-testid="toggle-language"
        aria-label={t(language, 'languageToggle')}
        title={t(language, 'languageToggle')}
        on:click={toggleLanguage}
      >
        <LanguageFlag language={language === 'de' ? 'en' : 'de'} />
        <span>{language === 'de' ? 'EN' : 'DE'}</span>
      </a>
    </div>
  </header>

  {#if profilesOpen}
    <ProfileDialog {language} {profiles} activeId={activeProfile?.id ?? null} loading={profilesLoading} loadError={profileLoadError}
      onReload={() => refreshProfiles(true)} onClose={closeProfiles} onCreate={createAndActivateProfile} onSelect={selectAndActivateProfile}
      onDelete={removeProfile} onExport={snapshotProfile} onImport={addImportedProfile} />
  {/if}

  {#if appView === 'loading'}
    <p class="loading-profile" data-testid="loading-profile" role="status">
      {t(language, mounted ? 'home.loadingProfile' : 'home.starting')}
    </p>
  {/if}
  {#if appView !== 'game'}
    <WelcomeScreen {language} {reducedMotion} {startupFailed} paused={profilesOpen} ready={appView === 'home'}
      onStart={openProfiles} onRetry={startLastProfile} />
  {:else}
  {#if saveError || retryProgramLoad}
    <div class="profile-storage-error" role="alert" data-testid="profile-storage-error">
      <p class="error-copy">{t(language, 'profiles.storageError')}</p>
      <button type="button" class="secondary-button" data-testid="retry-profile-storage" on:click={() => {
        if (saveError) void flushSaves();
        retryProgramLoad?.();
      }}>{t(language, 'profiles.retry')}</button>
    </div>
  {/if}

  {#if debugBuild && debugPanel && debugTools}
    <svelte:component
      this={debugPanel}
      level={levelConfig}
      {language}
      {allowAllLevels}
      exitHref={debugTools.exitHref}
      applySolution={(config, goal) => {
        const instructions = debugTools?.getSolution(config, goal);
        if (!instructions) return false;
        applySource(instructions);
        return true;
      }}
      setAutoSolution={debugTools.setAutoSolution}
      {setLevelAccess}
      {workerHintSeen}
      {toggleWorkerHintSeen}
      resetProfile={() => debugTools?.resetProfile(clearSession)}
    />
  {/if}

  <div class="workspace" bind:this={workspace} class:rail-collapsed={levelRailCollapsed} inert={selectingLevel}>
    <aside class="level-rail" bind:this={levelRail} on:scroll={clipRailItems} aria-label={t(language, 'assignments')} data-testid="level-rail">
      <div class="rail-heading" bind:this={railHeading} data-testid="level-rail-heading">
        {#if narrowScreen.current}
          <h2 class="rail-label">{t(language, 'levelRailTitle')}</h2>
        {:else}
          <div class="rail-label">{t(language, 'assignments')}</div>
        {/if}
        <button
          class="rail-toggle"
          type="button"
          data-testid="toggle-level-rail"
          aria-label={t(language, levelRailCollapsed ? 'expandAssignments' : 'collapseAssignments')}
          aria-expanded={!levelRailCollapsed}
          title={t(language, levelRailCollapsed ? 'expandAssignments' : 'collapseAssignments')}
          on:click={toggleLevelRail}
        >
          {#if levelRailCollapsed}
            <ChevronRight size={18} aria-hidden="true" />
          {:else}
            <ChevronLeft size={18} aria-hidden="true" />
          {/if}
        </button>
      </div>
      <div class="rail-items" bind:this={railItems}>
        <button
          class="level-node prologue-node"
          data-testid="open-campaign-prologue"
          aria-haspopup="dialog"
          aria-label={t(language, 'prologue')}
          title={t(language, 'prologue')}
          disabled={running || stepping}
          on:click={() => { storyWindow = { mode: 'prologue', levelId: null, replay: true }; }}
        >
          <span class="node-number" aria-hidden="true"><ScrollText size={16} /></span>
          <strong>{t(language, 'prologue')}</strong>
        </button>
        {#each campaignChapters as group (group.id)}
          <section class="rail-chapter" data-testid={`campaign-chapter-${group.id}`} style:--chapter-accent={group.accent}>
            <h2>{group.title[language]}</h2>
            <div class="rail-chapter-levels">
              {#each group.levels as { level: candidate, index } (candidate.id)}
                {@const text = levelText(candidate, language)}
                {@const number = String(index + 1).padStart(2, '0')}
                {@const savedProgress = progress[candidate.id]}
                {@const speedStar = candidate.challenge && savedProgress?.speedPassed}
                {@const sizeStar = candidate.challenge && savedProgress?.sizePassed}
                {@const label = [number, text.title, text.department,
                  savedProgress && t(language, 'progress.assignmentComplete'),
                  speedStar && t(language, 'progress.speedGoalMet'),
                  sizeStar && t(language, 'progress.sizeGoalMet'),
                ].filter(Boolean).join(' · ')}
                <div class="level-row">
                  <button class:current-level={index === selectedLevelIndex} class="level-node" data-testid={`level-${candidate.id}`} data-order={candidate.order}
                    aria-label={label} title={label} aria-current={index === selectedLevelIndex ? 'step' : undefined}
                    disabled={!unlockedLevels[index]} on:click={() => chooseLevel(index)}>
                    <span class="node-number level-number" data-testid="level-number">
                      {number}
                      {#if savedProgress}
                        <span class="level-stars" aria-hidden="true">
                          <Star class="level-star-completion" size={11} fill="currentColor" data-testid="level-star-completion" />
                          <Star class="level-star-speed" size={11} fill={speedStar ? 'currentColor' : 'none'} data-testid="level-star-speed" />
                          <Star class="level-star-size" size={11} fill={sizeStar ? 'currentColor' : 'none'} data-testid="level-star-size" />
                        </span>
                      {/if}
                    </span>
                    <span><strong>{text.title}</strong><small>{text.department}</small></span>
                  </button>
                  {#if availableStoryIds.includes(candidate.id)}
                    {@const replayLabel = t(language, 'storyReplay', { level: number, title: text.title })}
                    <button
                      class="level-replay"
                      data-testid={`story-replay-${candidate.id}`}
                      aria-haspopup="dialog"
                      aria-label={replayLabel}
                      title={replayLabel}
                      disabled={running || stepping}
                      on:click={() => { storyWindow = { mode: 'replay', levelId: candidate.id }; }}
                    >
                      <MessageCircle size={15} aria-hidden="true" />
                    </button>
                  {/if}
                </div>
              {/each}
            </div>
          </section>
        {/each}
      </div>
    </aside>

    <section class="main-column">
      <div class="mission-card" bind:offsetHeight={missionHeight}>
        <div class="mission-summary">
          <span class="eyebrow">{t(language, 'mission')} {String(level.order).padStart(2, '0')} / {displayLevel.department}</span>
          <h1 bind:this={missionHeading} tabindex="-1" data-testid="current-mission" data-level-id={level.id} data-legacy={level.legacy ?? false}>{displayLevel.title}</h1>
          <p data-testid="level-description">{displayLevel.description}</p>
          <div class="objective" data-testid="level-objective" data-walkthrough-anchor="objective">
            <span>{t(language, 'target')}</span><strong>{displayLevel.objective}</strong>
          </div>
          {#if levelConfig.additionalHints?.length}
            <CommandGuide
              availableOps={[]}
              {language}
              hintsOnly
              additionalHints={levelConfig.additionalHints.map((hint) => hint[language])}
              onDismiss={showResultWhenReady}
            />
          {/if}
        </div>
        <div class="mission-facts" hidden={!session && !level.facts.length}>
          {#if session}
            <section class="mission-progress" aria-labelledby="mission-progress-heading" data-testid="mission-progress"
              data-completed={Boolean(currentProgress)} data-size-passed={currentProgress?.sizePassed ?? false}
              data-speed-passed={currentProgress?.speedPassed ?? false} data-completed-at={currentProgress?.completedAt}>
              <h2 id="mission-progress-heading">{debugBuild && debugTools ? debugTools.progressTitle(language) : t(language, 'progress.title')}</h2>
              <span class="record-status" role="status">{loadedRecord ? t(language, loadedRecord === 'size' ? 'progress.loadedSize' : 'progress.loadedSpeed') : ''}</span>
              <dl>
                <div>
                  <dt>{t(language, 'progress.levelComplete')}</dt>
                  <dd data-testid="saved-completion"><GoalStatus {language} passed={Boolean(currentProgress)} /></dd>
                </div>
                {#if level.challenge}
                  <div>
                    <dt>{t(language, 'progress.commands')}</dt>
                    <dd data-testid="saved-size-goal">
                      {#if records.size}
                        {@const shortest = records.size}
                        <button class="load-record" data-testid="load-best-size" data-loaded={loadedRecord === 'size'} disabled={recordLoadingDisabled}
                          title={t(language, 'progress.loadSize')} aria-label={t(language, 'progress.loadSize')}
                          on:click={() => loadRecord('size', shortest)}>
                          <svelte:component this={loadedRecord === 'size' ? Check : FolderOpen} size={16} aria-hidden="true" />
                        </button>
                      {/if}
                      <span class="progress-ratio" data-testid="best-size">{currentProgress?.bestSize ?? '—'}/{level.challenge.size}</span>
                      <GoalStatus {language} passed={currentProgress?.sizePassed ?? false} />
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {t(language, 'progress.steps')}
                      <small class="saved-speed-workload" data-testid="saved-speed-workload" data-count={speedTestRunCount}>
                        {t(language, speedTestRunCount === 1 ? 'speedTestOneRun' : 'speedTestRuns', { count: speedTestRunCount })}
                      </small>
                    </dt>
                    <dd data-testid="saved-speed-goal">
                      {#if records.speed}
                        {@const fastest = records.speed}
                        <button class="load-record" data-testid="load-best-speed" data-loaded={loadedRecord === 'speed'} disabled={recordLoadingDisabled}
                          title={t(language, 'progress.loadSpeed')} aria-label={t(language, 'progress.loadSpeed')}
                          on:click={() => loadRecord('speed', fastest)}>
                          <svelte:component this={loadedRecord === 'speed' ? Check : FolderOpen} size={16} aria-hidden="true" />
                        </button>
                      {/if}
                      <span class="progress-ratio" data-testid="best-speed" data-steps={currentProgress?.bestSpeed} data-target={level.challenge.speed}>
                        {t(language, 'speedTestScore', { steps: currentProgress?.bestSpeed ?? '—', limit: level.challenge.speed })}
                      </span>
                      <GoalStatus {language} passed={currentProgress?.speedPassed ?? false} />
                    </dd>
                  </div>
                {/if}
              </dl>
              {#if currentProgress}
                <p>{t(language, 'progress.completed')} <time datetime={new Date(currentProgress.completedAt).toISOString()}>
                  {new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(currentProgress.completedAt)}
                </time></p>
              {/if}
            </section>
          {/if}
          {#if level.facts.length}
            <section class="facts" aria-labelledby="facts-heading" data-testid="level-facts">
              <h2 id="facts-heading">{t(language, 'facts')}</h2>
              {#each level.facts as fact, index (index)}
                <article class="fact">
                  <h3>{fact.title[language]}</h3>
                  <p>{fact.text[language]}</p>
                </article>
              {/each}
            </section>
          {/if}
        </div>
      </div>

      <div class="scene-card" data-testid="scene-card" class:arrival={arrival && !reducedMotion} style:--chapter-accent={chapter.accent}
        bind:this={sceneCard} bind:offsetHeight={cardHeight} style:--card-height={`${cardHeight}px`} style:--footer-height={`${footerHeight}px`}>
        {#key `${activeProfile?.id ?? 'preview'}-${level.id}-${roundSeed}-${compactOffice}`}
          <OfficeScene
            canEditMemory={!loadingProgram && !retryProgramLoad}
            memoryNames={activeProgram.memoryNames ?? {}}
            onEditMemory={() => { if (running) paused = true; }}
            onSaveMemory={setMemoryName}
            compact={compactOffice}
            {level} {events} {reducedMotion} {language} {running} paused={paused || (profilesOpen && (running || stepping))} {playbackId} {snapshot} {rewindFrom}
            playbackSpeed={stepping ? 1 : playbackSpeed}
            showWorkerHint={workerHintEligible}
            {workerHintSeen}
            onWorkerHintShown={markWorkerHintSeen}
            {workerVariant} onToggleWorkerVariant={toggleWorkerVariant}
            {stopBeforeInstruction} onPlaybackComplete={finishPlayback} onEventPlayed={trackPlayback} onInstructionStarted={highlightInstruction}
          />
        {/key}
        <div class="scene-footer" class:controls-only={cardHeight + 24 > viewportHeight} bind:offsetHeight={footerHeight}>
          <div class="scene-controls">
            <div class="transport-bar">
              <PlaybackSplitButton
                {language}
                action={running && !paused ? 'pause' : paused || canResumeFromPosition ? 'resume' : 'run'}
                disabled={walkthroughPractice !== null || stepping || loadingProgram || Boolean(retryProgramLoad)}
                speed={playbackSpeed}
                bind:primaryButton={runButton}
                onPlaybackAction={handlePlaybackAction}
                onSpeedChange={changePlaybackSpeed}
              />
              <button class="secondary-button" data-testid="previous-step" on:click={stepBack} disabled={position === 0 || stepping}>|◂ {t(language, 'previousStep')}</button>
              <button class="secondary-button" data-testid="step-program" data-walkthrough-anchor="step" bind:this={stepButton} on:click={stepProgram} disabled={!canStep}>▸| {t(language, 'step')}</button>
              <button class="secondary-button" data-testid="reset-program" on:click={resetRun}>↺ {t(language, 'reset')}</button>
              {#if levelConfig.testPlan}
                <button class="secondary-button" data-testid="new-packages" on:click={newPackages} disabled={walkthroughPractice !== null}>{t(language, 'newPackages')}</button>
              {/if}
            </div>
            {#if playbackStepLimit}
              {@const stepLimitMessage = playbackStepLimit === 'visible' ? 'playbackVisibleStepLimit' : 'playbackHiddenStepLimit'}
              <div class="playback-warning">
                <p class="error-copy" role="alert" data-testid="playback-step-limit" data-test-scope={playbackStepLimit} data-message-id={stepLimitMessage}>
                  {t(language, stepLimitMessage)}
                </p>
                {#if playbackStepLimit === 'visible' && position < history.length - 1}
                  <button type="button" class="secondary-button" data-testid="playback-final-state" on:click={showFinalState}>
                    {t(language, 'showFinalState')}
                  </button>
                {/if}
              </div>
            {/if}
            {#if history.length > 1}
              {@const current = history[position]?.state.steps ?? 0}
              {@const total = history[history.length - 1].state.steps}
              <label class="timeline">
                <span>{t(language, 'timeline')}</span>
                <input type="range" min="0" max={history.length - 1} step="1" value={position} on:input={seek} bind:this={playbackTimeline}
                  aria-label={t(language, 'timeline')} aria-valuetext={t(language, 'timelineSteps', { current, total })} data-testid="playback-timeline" />
                <span aria-hidden="true" data-testid="playback-step-count" data-steps={current}>{current} / {total}</span>
              </label>
            {/if}
          </div>
          <ChapterMotif {chapter} {language} completed={completedLevels} />
        </div>
      </div>
    </section>

    <aside class="right-column" bind:offsetHeight={rightColumnHeight} style:--column-height={`${rightColumnHeight}px`}
      class:playback={history.length > 1 && walkthroughStep === null}
      style:--scene-bottom={`${missionHeight + cardHeight}px`}>
      {#if !loadingProgram && !retryProgramLoad}
      {#key activeProgram.id}
        <div
          class="workflow-float"
          class:dragging={workflowDrag !== null}
          class:moved={workflowPosition !== null}
          data-testid="workflow-panel"
          bind:this={workflowPanel}
          style:left={workflowPosition ? `${workflowPosition.x}px` : undefined}
          style:top={workflowPosition ? `${workflowPosition.y}px` : undefined}
        >
          <ProgramEditor bind:this={programEditor} program={activeProgram} availableOps={level.availableOps} memorySlots={level.memorySlots} warehouseGrid={level.warehouseGrid} allowIndirect={level.allowIndirect} {activeInstructionId} onChange={updateProgram} onDialogDismiss={showResultWhenReady} onWorkflowPointerDown={startWorkflowDrag} onWorkflowPointerMove={moveWorkflowPanel} onWorkflowPointerUp={stopWorkflowDrag} onWorkflowKeyDown={nudgeWorkflowPanel} {language} {reducedMotion} walkthroughActive={walkthroughStep !== null}
            {breakpoints} {haltedInstructionId} onToggleBreakpoint={toggleBreakpoint}
            practiceInstruction={walkthroughStep === 'insert' || walkthroughStep === 'execute' ? walkthroughInstruction : undefined} />
        </div>
        <ControlReport program={activeProgram} {level} {result} {failure} {language} onApply={applySource} />
      {/key}
      {/if}
    </aside>
  </div>
  {/if}
</main>
<footer class="game-footer">
  <a data-testid="privacy-link" data-sveltekit-preload-code="eager"
    href={resolve('/[info]', { info: language === 'de' ? 'datenschutz' : 'privacy' }) + '/'}>
    {#if navigating.to?.route.id === '/[info]'}
      <span data-testid="privacy-loading" role="status">{t(language, 'privacy.loading')}</span>
    {:else}
      {t(language, 'privacy.link')}
    {/if}
  </a>
  <span data-testid="app-version">v{version}</span>
</footer>

{#if storyWindow}
  <StoryDialog
    {language}
    {reducedMotion}
    {storyVoicesEnabled}
    onStoryVoicesChange={setStoryVoices}
    sceneId={storyWindow.levelId}
    replay={storyWindow.mode === 'replay'}
    prologueMode={storyWindow.mode === 'prologue' ? (storyWindow.replay ? 'replay' : 'start') : null}
    onContinue={acknowledgeScene}
    onClose={closeStory}
  />
{/if}

{#if !profilesOpen && !(walkthroughPending && selectedLevelIndex === 0) && showAssignmentIntro && (introducedCommands.length || levelConfig.introHint)}
  <CommandGuide
    availableOps={introducedCommands}
    allowIndirect={levelConfig.allowIndirect}
    {language}
    introduction
    introHint={levelConfig.introHint?.[language]}
    onDismiss={dismissAssignmentIntro}
  />
{/if}

{#if walkthroughInvitation || walkthroughStep}
  <Walkthrough step={walkthroughStep ?? 'invite'} scope={workspace} {language} {reducedMotion} {level}
    command={walkthroughCommand} advanceDisabled={walkthroughStep === 'goal' && stepping}
    onNext={walkthroughStep ? advanceWalkthrough : startWalkthrough}
    onSkip={walkthroughStep ? () => { void leaveWalkthrough(); } : skipWalkthroughInvitation} />
{/if}

{#if resultModal && result && (result.passed || failure)}
  <ResultDialog
    bind:this={resultDialog}
    {result}
    {failure}
    {level}
    {language}
    nextLevelPreview={selectedLevelIndex < levels.length - 1
      ? { id: levels[selectedLevelIndex + 1].id, title: `${String(selectedLevelIndex + 2).padStart(2, '0')} · ${levelText(levels[selectedLevelIndex + 1], language).title}` }
      : null}
    nextLevelLabel={t(language, debugBuild && debugTools ? 'nextLevel' : 'nextUnlocked')}
    continueLabel={t(language, selectedLevelIndex === levels.length - 1
      ? 'storyEndScene'
      : seenScenes.includes(level.id) ? 'nextLevel' : 'storyAfterResult')}
    onClose={closeResultModal}
    onUseTestData={useTestData}
    onContinue={goToNextLevel}
  />
{/if}
