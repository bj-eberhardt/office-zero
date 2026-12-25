<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import { tick } from 'svelte';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';
  import { PLAYBACK_SPEEDS, type PlaybackSpeed } from '#lib/playbackSpeed';

  let { language, speed, action, disabled = false, primaryButton = $bindable(), onPlaybackAction, onSpeedChange }: {
    language: Language;
    speed: PlaybackSpeed;
    action: 'run' | 'pause' | 'resume';
    disabled?: boolean;
    primaryButton?: HTMLButtonElement;
    onPlaybackAction: () => void;
    onSpeedChange: (speed: PlaybackSpeed) => void;
  } = $props();

  const optionsId = $props.id();
  let root: HTMLDivElement;
  let trigger: HTMLButtonElement;
  let options = $state<HTMLDivElement>();
  let open = $state(false);
  const numberFormat = $derived(new Intl.NumberFormat(language));
  const selectedLabel = $derived(`${numberFormat.format(speed)}×`);

  function close(restoreFocus = false) {
    open = false;
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  async function toggle() {
    if (open) {
      close();
      return;
    }
    open = true;
    await tick();
    if (open) options?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }

  $effect(() => {
    if (!open) return;

    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !root.contains(event.target)) close();
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close(true);
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  });
</script>

<div class="playback-buttons" bind:this={root}>
  <button
    type="button"
    class="primary-button play"
    bind:this={primaryButton}
    data-testid="run-program"
    data-action={action}
    {disabled}
    onclick={() => { close(); onPlaybackAction(); }}
  >
    {#if action === 'pause'}
      <Pause size={13} aria-hidden="true" />
    {:else}
      <Play size={13} aria-hidden="true" />
    {/if}
    {t(language, action)}
  </button>
  <button
    type="button"
    class="primary-button speed-toggle"
    data-testid="playback-speed-toggle"
    data-rate={speed}
    bind:this={trigger}
    aria-label={`${t(language, 'playbackSpeed')} · ${selectedLabel}`}
    aria-expanded={open}
    aria-controls={open ? optionsId : undefined}
    onclick={toggle}
  >
    {selectedLabel}
    <ChevronDown size={12} aria-hidden="true" />
  </button>
  {#if open}
    <div
      class="speed-options"
      id={optionsId}
      role="group"
      aria-label={t(language, 'playbackSpeed')}
      bind:this={options}
      data-testid="playback-speed-options"
    >
      {#each PLAYBACK_SPEEDS as rate (rate)}
        <button
          type="button"
          class="secondary-button"
          data-testid={`playback-speed-${rate}`}
          aria-pressed={rate === speed}
          onclick={() => { onSpeedChange(rate); close(true); }}
        >{numberFormat.format(rate)}×</button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .playback-buttons { position: relative; display: inline-flex; flex: none; }
  .play, .speed-toggle { min-height: 44px; touch-action: manipulation; }
  .play {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    min-width: 108px;
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }
  .speed-toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-width: 52px;
    padding-inline: 4px;
    border-start-start-radius: 0;
    border-end-start-radius: 0;
    border-inline-start-color: #9c743d;
    font-variant-numeric: tabular-nums;
  }
  .speed-toggle[aria-expanded='true'] :global(svg) { transform: rotate(180deg); }
  .speed-options {
    position: absolute;
    z-index: 4;
    inset-inline-end: 0;
    bottom: calc(100% + 6px);
    display: grid;
    min-width: 84px;
    gap: 4px;
    padding: 5px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--panel);
    box-shadow: 0 8px 18px #0006;
  }
  .speed-options button { min-height: 44px; touch-action: manipulation; }
  .speed-options [aria-pressed='true'] { border-color: var(--mint); color: var(--mint); }
</style>
