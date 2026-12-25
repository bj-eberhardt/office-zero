<script lang="ts">
  import { asset } from '$app/paths';
  import Pause from '@lucide/svelte/icons/pause';
  import Play from '@lucide/svelte/icons/play';
  import { onMount } from 'svelte';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';
  import StoryCharacter from './StoryCharacter.svelte';
  import StoryHall from './StoryHall.svelte';

  export let language: Language;
  export let reducedMotion: boolean;

  const cast = ['mara', 'toni', 'ruth'] as const;
  const exterior = asset('story/outro-exterior.webp');
  let paused = false;
  let hidden = false;
  let systemReduced = false;
  let finished = false;
  $: still = reducedMotion || systemReduced;
  $: stopped = paused || hidden;
  $: pauseLabel = t(language, paused ? 'storyResume' : 'storyPause');

  onMount(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => { systemReduced = preference.matches; };
    const updateVisibility = () => { hidden = document.hidden; };
    updateMotion();
    updateVisibility();
    preference.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      preference.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  });
</script>

<section class="outro" class:stopped class:still data-testid="campaign-outro" data-finished={finished || still} aria-label={t(language, 'outroDescription')}>
  <div class="theatre" aria-hidden="true">
    {#if !still}
      <StoryHall {language} closing paused={stopped} />
    {/if}
    <div class="street" data-testid="outro-street">
      <div class="building" style:--exterior={`url("${exterior}")`}>
        <img class="backdrop" src={exterior} alt="" />
        <div class="vestibule"></div>
        <div class="leaf left"></div>
        <div class="leaf right"></div>
      </div>
      {#each cast as speaker, index (speaker)}
        <div class="walker" style:--delay={`${2.55 + index * .72}s`} style:--portrait-x={`${43 + index * 12}%`} data-testid={`outro-character-${speaker}`}>
          <StoryCharacter {speaker} smiling walking={!still && !finished} paused={stopped} reduced={still} />
        </div>
      {/each}
      <div class="curtain"></div>
    </div>
  </div>
  <div class="end-card" on:animationend={() => { finished = true; }} data-testid="outro-end-card" aria-hidden={!finished && !still}>
    <strong>Office Zero</strong>
    <span>{t(language, 'outroComplete')}</span>
  </div>
  {#if !still && !finished}
    <button
      class="story-control pause"
      type="button"
      data-testid="outro-pause"
      aria-label={pauseLabel}
      title={pauseLabel}
      on:click={() => { paused = !paused; }}
    >
      {#if paused}
        <Play size={17} aria-hidden="true" data-testid="story-play-icon" />
      {:else}
        <Pause size={17} aria-hidden="true" data-testid="story-pause-icon" />
      {/if}
    </button>
  {/if}
</section>

<style>
  .outro {
    position: relative; isolation: isolate; overflow: hidden; aspect-ratio: 16 / 9;
    background: #232b29; border: 1px solid #536858; border-radius: 12px; margin-top: 12px; container-type: inline-size;
  }
  .theatre, .street, .building, .backdrop, .leaf, .curtain { position: absolute; inset: 0; }
  .theatre { overflow: hidden; }
  .street { animation: street-in 1.05s 1.48s ease both; overflow: hidden; }
  .building { animation: street-push 8s 1.5s cubic-bezier(.15,.55,.3,1) both; }
  .backdrop { width: 100%; height: 100%; object-fit: fill; }
  .vestibule {
    position: absolute; inset: 61.2% 64.55% 17.55% 20.5%;
    background: linear-gradient(90deg,#432e23,#8f653c 30%,#bb8a50 48%,#664132 75%,#322821);
    box-shadow: inset 0 0 9px #241d19;
  }
  .vestibule::before {
    content: ''; position: absolute; inset: 9% 29% 27%; border: 2px solid #6e5031;
    background: linear-gradient(90deg, transparent 47%, #80613d 48% 53%, transparent 54%), linear-gradient(#f6cf83,#b77d49);
    box-shadow: 0 0 8px #f7bd6b58;
  }
  .vestibule::after {
    content: ''; position: absolute; inset: 72% 0 0; clip-path: polygon(29% 0,71% 0,100% 100%,0 100%);
    background: repeating-linear-gradient(#ab7951 0 3px,#95613e 3px 4px);
  }
  .leaf { background: var(--exterior) center / 100% 100%; animation: open-doors 3.75s 2.14s ease-in-out both; }
  .leaf.left { clip-path: inset(61% 71.9% 17.45% 20.45%); transform-origin: 20.45% 72%; }
  .leaf.right { clip-path: inset(61% 64.45% 17.45% 28.1%); transform-origin: 35.55% 72%; }
  .walker {
    position: absolute; left: 28%; bottom: 9%; width: 8%; height: 22%;
    transform: translateX(-50%); animation: depart 5s var(--delay) linear both;
    filter: drop-shadow(2px 3px 4px #231d1b75);
  }
  .curtain { background: linear-gradient(90deg, #121c1bef, #161f1b85 64%, #251f1850); animation: curtain-in 1.35s 8.42s ease both; }
  .end-card {
    position: absolute; inset: auto 9% 15%;
    display: grid; gap: .45rem; color: #ffe4ae; text-shadow: 0 2px 12px #100f10ed;
    animation: title-in 1.05s 9s cubic-bezier(.2,.7,.25,1) both;
  }
  .end-card strong { font: 600 clamp(2rem, 9cqw, 5rem)/.95 'Instrument Serif', Georgia, serif; }
  .end-card span { font: 600 clamp(.63rem, 2cqw, .97rem)/1.4 'DM Mono', monospace; letter-spacing: .14em; text-transform: uppercase; }
  .pause { position: absolute; top: 0; right: 0; }
  .stopped :is(.street, .building, .leaf, .walker, .curtain, .end-card) { animation-play-state: paused; }
  .still :is(.street, .building, .leaf, .walker, .curtain, .end-card) { animation: none; }
  .still :is(.vestibule, .leaf) { display: none; }
  .still .walker { left: var(--portrait-x); }
  .still .curtain { background: linear-gradient(130deg,#121c1baf,transparent 57%); }
  .still .end-card { bottom: 61%; }
  @media (prefers-reduced-motion: reduce) {
    :is(.street, .building, .leaf, .walker, .curtain, .end-card) { animation: none !important; }
    :is(.vestibule, .leaf) { display: none; }
    .walker { left: var(--portrait-x); }
  }
  @keyframes street-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes street-push { from { transform: scale(1); } to { transform: scale(1.055); } }
  @keyframes open-doors { 0%, 100% { transform: scaleX(1); } 16%, 78% { transform: scaleX(.20); } }
  @keyframes depart {
    0% { left: 28%; opacity: 0; transform: translateX(-50%) scale(.91); }
    9% { left: 34%; opacity: 1; transform: translateX(-50%) scale(1); }
    100% { left: 109%; opacity: 1; transform: translateX(-50%) scale(1); }
  }
  @keyframes curtain-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes title-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
</style>
