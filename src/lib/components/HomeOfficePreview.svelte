<script lang="ts">
  import { onMount } from 'svelte';
  import { asset } from '$app/paths';
  import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
  import ArrowUpFromLine from '@lucide/svelte/icons/arrow-up-from-line';
  import { t } from '#lib/content/i18n';
  import { levels } from '#lib/content/levels';
  import { commandLabels, type Language, type LevelDefinition } from '#lib/core/types';
  import OfficeScene from './OfficeScene.svelte';

  export let language: Language;
  export let reducedMotion: boolean;
  export let paused: boolean;
  export let ready: boolean;

  $: message = t(language, 'home.previewMessage');
  $: input = Array.from(message);
  $: demo = {
    ...levels[0],
    testCases: [{ input, expectedOutput: input, hidden: false }]
  } satisfies LevelDefinition;
  const commands = ['input', 'output'] as const;
  let active: 'input' | 'output' | null = null;
  let systemReduced = true;
  let mounted = false;
  let width = 0;
  $: compact = width > 0 && width <= 520;
  $: still = reducedMotion || systemReduced;

  onMount(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    function updateMotion() {
      systemReduced = preference.matches;
      active = null;
    }
    updateMotion();
    mounted = true;
    preference.addEventListener('change', updateMotion);
    return () => preference.removeEventListener('change', updateMotion);
  });
</script>

<div class="demo" bind:clientWidth={width} class:compact data-testid="welcome-demo" data-motion={still ? 'static' : 'animated'}>
  <div class="scene" role="img" aria-label={t(language, 'home.previewDescription', { message })}>
    <noscript><img src={asset('office-zero.jpg')} alt="" /></noscript>
    {#if ready && mounted && width}
      {#key `${still}-${compact}-${language}`}
        <OfficeScene mode="preview" {compact} level={demo} {language} reducedMotion={still} {paused}
          onPreviewCommand={(command) => active = command} />
      {/key}
    {/if}
  </div>
  <div class="commands">
    {#each commands as command}
      <article class:output={command === 'output'} data-active={active === command && !still}
        data-testid={`welcome-command-${command}`}>
        <strong>
          {#if command === 'input'}
            <ArrowDownToLine size={18} aria-hidden="true" />
          {:else}
            <ArrowUpFromLine size={18} aria-hidden="true" />
          {/if}
          {commandLabels[command]}
        </strong>
        <p>{t(language, command === 'input' ? 'home.input' : 'home.output')}</p>
      </article>
    {/each}
  </div>
</div>

<style>
  .scene {
    aspect-ratio: var(--office-width, 1200) / 580;
    border-radius: 18px;
    overflow: hidden;
    background: var(--panel);
    border: 1px solid #496261;
    box-shadow: 0 14px 40px #0003;
  }
  .compact { --office-width: 760; }
  img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .commands { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin-top: 1.5rem; }
  article {
    --accent: var(--gold);
    color: #496261;
    position: relative;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 1rem 1.2rem;
  }
  article.output { --accent: var(--mint); }
  article::before {
    content: '';
    position: absolute;
    bottom: 100%;
    left: var(--connector, 23%);
    height: 1.5rem;
    border-left: 2px solid currentColor;
  }
  .compact .commands { --connector: 31%; }
  article.output::before { left: auto; right: var(--connector, 23%); }
  article[data-active="true"] {
    color: var(--accent);
    border-color: var(--accent);
    background: color-mix(in srgb, var(--accent) 8%, var(--panel));
  }
  strong {
    display: flex;
    gap: .55rem;
    align-items: center;
    color: var(--accent);
    font: bold 1rem ui-monospace, monospace;
    letter-spacing: .06em;
  }
  p { color: #c1d0c8; margin: .55rem 0 0; font-size: .92rem; line-height: 1.45; }
  @media (max-width: 520px) {
    .commands { gap: .5rem; margin-top: 1rem; }
    article { padding: .75rem; }
    article::before { height: 1rem; }
    strong { font-size: .88rem; }
    p { font-size: .82rem; }
  }
</style>
