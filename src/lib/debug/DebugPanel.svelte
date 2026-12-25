<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import type { Language, LevelConfig } from '#lib/core/types';
  import { debugMessages } from './messages';

  export let level: LevelConfig;
  export let language: Language;
  export let allowAllLevels: boolean;
  export let exitHref: string;
  export let applySolution: (level: LevelConfig, goal?: 'standard' | 'speed') => boolean;
  export let setAutoSolution: (enabled: boolean) => void;
  export let setLevelAccess: (enabled: boolean) => void;
  export let workerHintSeen: boolean;
  export let toggleWorkerHintSeen: () => void;
  export let resetProfile: () => void;

  let open = false;
  let auto = true;
  let failedFor: string | null = null;
  $: copy = debugMessages[language];
</script>

<section class="debug-console" aria-label={copy.title} data-testid="debug-console">
  <button type="button" class="debug-toggle" data-testid="debug-mode" aria-expanded={open} aria-controls="debug-options" on:click={() => { open = !open; }}>
    <span class="debug-dot" aria-hidden="true"></span>
    {copy.title}
    <ChevronDown size={16} aria-hidden="true" />
  </button>
  {#if open}
    <div class="debug-options" id="debug-options" data-testid="debug-panel">
      <button type="button" class="primary-button" data-testid="debug-apply-solution" on:click={() => { failedFor = applySolution(level) ? null : level.id; }}>{copy.apply}</button>
      <button type="button" class="secondary-button" data-testid="debug-apply-speed-solution" on:click={() => { failedFor = applySolution(level, 'speed') ? null : level.id; }}>{copy.applySpeed}</button>
      <button type="button" class="secondary-button" data-testid="debug-auto-solution" aria-pressed={auto} on:click={() => { auto = !auto; setAutoSolution(auto); }}>{copy.auto}</button>
      <button type="button" class="secondary-button" data-testid="debug-unlock-all" aria-pressed={allowAllLevels} on:click={() => setLevelAccess(!allowAllLevels)}>{copy.unlock}</button>
      <button type="button" class="secondary-button" data-testid="debug-worker-hint" aria-pressed={workerHintSeen} on:click={toggleWorkerHintSeen}>{workerHintSeen ? copy.workerHintShown : copy.workerHintUnshown}</button>
      <button type="button" class="secondary-button" data-testid="debug-reset-profile" on:click={resetProfile}>{copy.resetProfile}</button>
      <div class="debug-links">
        {#if level.source}
          <a data-testid="debug-level-source" data-source-level={level.source.level} href={level.source.url} target="_blank" rel="noopener noreferrer">{copy[level.legacy ? 'legacy' : 'inspired']} · HRM {level.source.level}</a>
        {:else}
          <span>{copy.original}</span>
        {/if}
        <a data-testid="exit-debug" href={exitHref} data-sveltekit-reload>{copy.exit}</a>
      </div>
      {#if failedFor === level.id}
        <p role="status" data-testid="debug-solution-error">{copy.error}</p>
      {/if}
    </div>
  {/if}
</section>

<style>
  .debug-console { display: grid; justify-items: center; width: min(100%, 520px); margin: 8px auto 0; }
  .debug-toggle { display: inline-flex; min-height: 36px; align-items: center; gap: .55rem; padding: 0 .8rem; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); color: var(--cream); }
  .debug-toggle[aria-expanded='true'] :global(svg) { transform: rotate(180deg); }
  .debug-dot { width: .45rem; height: .45rem; border-radius: 50%; background: var(--gold); }
  .debug-options { display: flex; flex-wrap: wrap; justify-content: center; gap: .5rem; width: 100%; margin-top: .45rem; padding: .7rem; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); }
  .debug-options [aria-pressed='true'] { border-color: var(--mint); color: var(--mint); }
  .debug-links { flex: 1 0 100%; display: flex; justify-content: space-between; gap: .5rem; padding: .15rem; font-size: .75rem; color: var(--muted); }
  .debug-links a { color: var(--cream); padding-block: .35rem; }
  .debug-options p { margin: 0; color: var(--danger); }
</style>
