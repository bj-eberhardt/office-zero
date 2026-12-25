<script lang="ts">
  import Play from '@lucide/svelte/icons/play';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';
  import HomeOfficePreview from './HomeOfficePreview.svelte';

  export let language: Language;
  export let reducedMotion: boolean;
  export let paused: boolean;
  export let ready: boolean;
  export let startupFailed: boolean;
  export let onStart: () => void;
  export let onRetry: () => void;

  $: [name, genre] = t(language, 'pageTitle').split(' – ');
</script>

<section class="welcome" class:checking={!ready} data-testid="welcome-screen" aria-labelledby="welcome-title">
  <div class="introduction" data-testid="welcome-introduction">
    <h1 id="welcome-title">{name} <span>{genre}</span></h1>
    <p>{t(language, 'gameIntro')}</p>
    {#if startupFailed}
      <p class="error-copy" role="alert" data-testid="startup-error">{t(language, 'profiles.storageError')}</p>
      <button data-testid="retry-profiles" on:click={onRetry}>{t(language, 'profiles.retry')}</button>
    {:else}
      <button data-testid="start-game" disabled={!ready || paused} on:click={onStart}>
        <Play size={19} fill="currentColor" aria-hidden="true" />
        {t(language, 'home.startGame')}
      </button>
      <noscript><p>{t(language, 'home.requiresScript')}</p></noscript>
    {/if}
  </div>
  <HomeOfficePreview {language} {reducedMotion} {paused} {ready} />
</section>

<style>
  .welcome {
    display: grid;
    grid-template-columns: minmax(0, .8fr) minmax(28rem, 1.2fr);
    gap: clamp(2rem, 5vw, 5rem);
    align-items: center;
    width: min(100%, 82rem);
    margin: auto;
    padding: clamp(2rem, 6vh, 5rem) 1.5vw;
  }
  h1 {
    margin: 0;
    color: var(--cream);
    font: bold clamp(3rem, 6.3vw, 6rem)/1 Georgia, serif;
    letter-spacing: -.055em;
  }
  h1 span {
    display: block;
    color: var(--mint);
    font: 600 clamp(1rem, 1.5vw, 1.3rem)/1.4 system-ui, sans-serif;
    letter-spacing: -.015em;
    margin-top: .75rem;
  }
  p {
    color: #c1d0c8;
    max-width: 42ch;
    font-size: clamp(1rem, 1.3vw, 1.125rem);
    line-height: 1.65;
    margin: 1.3rem 0 2rem;
  }
  button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: .75rem;
    min-height: 54px;
    padding: .8rem 2rem;
    border-radius: 10px;
    border: 1px solid var(--cream);
    color: #202721;
    background: linear-gradient(#f4cf90, var(--gold));
    box-shadow: 0 3px #906735, 0 10px 24px #0004;
    font-size: 1.08rem;
    font-weight: 750;
  }
  button:hover { filter: brightness(1.08); }
  button:focus-visible { outline: 3px solid var(--mint); outline-offset: 6px; }
  button:active { transform: translateY(2px); }
  @media (scripting: enabled) { .checking { display: none; } }
  @media (max-width: 900px) {
    .welcome { grid-template-columns: minmax(0, 1fr); max-width: 40rem; padding: 2rem 0; }
    h1 { font-size: clamp(3rem, 11vw, 4.5rem); }
    p { margin: 1rem 0 1.5rem; max-width: none; }
  }
  @media (max-width: 760px) {
    button { width: 100%; }
  }
</style>
