<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { campaignChapters, campaignFinale, campaignPrologue, chapterFor, storyScenes } from '#lib/content/campaign';
  import { levelText, levels } from '#lib/content/levels';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';
  import StoryStage from './StoryStage.svelte';
  import StoryOutro from './StoryOutro.svelte';

  export let language: Language;
  export let sceneId: string | null;
  export let replay: boolean;
  export let reducedMotion = false;
  export let prologueMode: 'start' | 'replay' | null = null;
  export let storyVoicesEnabled: boolean;
  export let onStoryVoicesChange: (enabled: boolean) => void;
  export let unlockedIds: string[];
  export let onReplay: (id: string) => void;
  export let onBack: () => void;
  export let onContinue: () => void;
  export let onClose: () => void;

  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let readyScene: string | null = null;
  let showOutro = false;
  $: chapter = prologueMode ? campaignChapters[0] : sceneId ? chapterFor(sceneId) : null;
  $: sceneLevel = levels.find(({ id }) => id === sceneId);
  $: lines = prologueMode ? campaignPrologue.lines : sceneId ? storyScenes[sceneId] : [];
  $: sceneKey = prologueMode ? `prologue-${prologueMode}` : sceneId;
  $: availableLevels = levels.filter(({ id }) => unlockedIds.includes(id));
  $: isFinale = sceneId === campaignFinale;

  onMount(() => {
    dialog.showModal();
    heading.focus({ preventScroll: true });
  });

  function navigate(action: () => void) {
    showOutro = false;
    readyScene = null;
    action();
    void tick().then(() => heading?.focus({ preventScroll: true }));
  }

  function beginOutro() {
    showOutro = true;
    void tick().then(() => heading?.focus({ preventScroll: true }));
  }

  function sceneReady() {
    readyScene = sceneKey;
    if (isFinale) beginOutro();
  }

  function dismiss(action: () => void) {
    dialog.close();
    action();
  }
</script>

<dialog
  bind:this={dialog}
  class="success-modal story-sheet"
  class:finale={showOutro}
  class:office-dialog={Boolean(sceneLevel) && !showOutro}
  data-testid={prologueMode ? 'campaign-prologue' : sceneId ? 'story-dialog' : 'story-archive'}
  data-after-level={sceneId}
  aria-labelledby="story-heading"
  lang={language}
  on:cancel|preventDefault={() => replay ? navigate(onBack) : dismiss(prologueMode === 'start' || showOutro ? onContinue : onClose)}
>
  {#if chapter && (prologueMode || sceneLevel)}
    <header class="story-heading" class:quiet-heading={showOutro}>
      <div>
        <span class="eyebrow">{prologueMode ? t(language, 'prologue') : chapter.title[language]}</span>
        <h2 id="story-heading" tabindex="-1" bind:this={heading} data-testid="story-title">
          {showOutro ? t(language, 'outroComplete') : prologueMode ? campaignPrologue.title[language] : sceneLevel && levelText(sceneLevel, language).title}
        </h2>
      </div>
    </header>
    {#if prologueMode}
      <p class="muted-copy" data-testid="prologue-opening">{campaignPrologue.opening[language]}</p>
    {/if}
    {#if showOutro}
      <StoryOutro {language} {reducedMotion} />
    {:else}
      {#key sceneKey}
        <StoryStage
          {chapter} {lines} {language} {reducedMotion} {storyVoicesEnabled} {onStoryVoicesChange}
          prologue={prologueMode !== null}
          readFinalLine={isFinale}
          pneumaticPost={sceneLevel?.environment === 'accounting'}
          onReady={sceneReady}
        />
      {/key}
    {/if}
    <div class="story-actions">
      {#if showOutro}
        <button type="button" class="primary-button" data-testid="outro-close" on:click={() => replay ? navigate(onBack) : dismiss(onContinue)}>
          {t(language, replay ? 'storyBack' : 'storyFinish')}
        </button>
      {:else if prologueMode}
        {@const action = readyScene === sceneKey ? 'storyContinue' : 'storySkip'}
        <button
          type="button"
          class={action === 'storyContinue' ? 'primary-button' : 'secondary-button'}
          data-testid="prologue-action"
          data-message-id={action}
          on:click={() => dismiss(prologueMode === 'start' ? onContinue : onClose)}
        >{t(language, action)}</button>
      {:else if replay}
        <button type="button" class="secondary-button" data-testid="story-back" on:click={() => navigate(onBack)}>{t(language, 'storyBack')}</button>
        {#if isFinale}
          <button type="button" class="primary-button" data-testid="story-continue" on:click={beginOutro}>{t(language, 'storyOutro')}</button>
        {/if}
      {:else}
        <button type="button" class="secondary-button" data-testid="story-skip" on:click={() => dismiss(onContinue)}>{t(language, 'storySkip')}</button>
        <button type="button" class="primary-button" data-testid="story-continue" disabled={!isFinale && readyScene !== sceneKey} on:click={() => isFinale ? beginOutro() : dismiss(onContinue)}>
          {t(language, isFinale ? 'storyOutro' : sceneLevel?.order === levels.length ? 'storyFinish' : 'storyContinue')}
        </button>
      {/if}
    </div>
  {:else}
    <h2 id="story-heading" tabindex="-1" bind:this={heading}>{t(language, 'storyArchive')}</h2>
    {#if availableLevels.length}
      <ul class="story-index">
        {#each availableLevels as level (level.id)}
          <li><button type="button" class="secondary-button" data-testid={`story-replay-${level.id}`} on:click={() => navigate(() => onReplay(level.id))}>
            {String(level.order).padStart(2, '0')} · {levelText(level, language).title}
          </button></li>
        {/each}
      </ul>
    {:else}
      <p>{t(language, 'storyArchiveEmpty')}</p>
    {/if}
    <div class="story-actions">
      <button type="button" class="secondary-button" data-testid="close-story-archive" on:click={() => dismiss(onClose)}>{t(language, 'close')}</button>
    </div>
  {/if}
</dialog>

<style>
  .story-sheet {
    width: min(calc(100% - 32px), 580px);
    max-height: calc(100dvh - 32px);
    margin: auto;
  }
  .story-sheet::backdrop { background: rgb(9 17 18 / .8); }
  .story-sheet.office-dialog { width: min(calc(100% - 32px), 844px); }
  .story-sheet.finale { width: min(calc(100% - 24px), 880px); padding: 12px; }
  .quiet-heading { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  h2[tabindex="-1"]:focus { outline: none; }
  .story-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; margin-top: 16px; }
  .story-index { display: grid; gap: 6px; padding: 0; list-style: none; }
  .story-index button { width: 100%; text-align: left; }
  button { min-height: 44px; }
</style>
