<script lang="ts">
  import { asset, resolve } from '$app/paths';
  import { t } from '#lib/content/i18n';
  import Seo from '#lib/components/Seo.svelte';
  import type { PageData } from './$types';

  export let data: PageData;
  $: language = data.language;
  $: if (typeof document !== 'undefined') document.documentElement.lang = language;

  const tools = [
    ['PixiJS', 'pixijs/pixijs', 'scene'],
    ['GSAP', 'greensock/GSAP', 'animation'],
    ['@lucide/svelte', 'lucide-icons/lucide', 'icons'],
    ['Babble Engine', 'wrongfloor-dev/babble-engine/tree/v1.5.1', 'voices'],
    ['Svelte', 'sveltejs/svelte', 'ui'],
    ['SvelteKit', 'sveltejs/kit', 'routing'],
  ] as const;
</script>

<Seo {language} privacy />

<main data-testid="privacy-page" lang={language}>
  <nav>
    <a data-testid="privacy-back" href={language === 'de' ? resolve('/') : resolve('/en') + '/'}>← {t(language, 'privacy.back')}</a>
    <a data-testid="privacy-language" href={resolve('/[info]', { info: language === 'de' ? 'privacy' : 'datenschutz' }) + '/'}
      lang={language === 'de' ? 'en' : 'de'}>{language === 'de' ? 'English' : 'Deutsch'}</a>
  </nav>
  <h1>{t(language, 'privacy.title')}</h1>
  <h2>{t(language, 'privacy.data')}</h2>
  <p>{t(language, 'privacy.tracking')}</p>
  <p>{t(language, 'privacy.storage')}</p>
  <p>{t(language, 'privacy.deletion')}</p>
  <h2>{t(language, 'privacy.hosting')}</h2>
  <p>{t(language, 'privacy.connections')}</p>
  <h2>{t(language, 'privacy.original')}</h2>
  <p>
    {t(language, 'privacy.inspiration')}
    <a href="https://tomorrowcorporation.com/humanresourcemachine" rel="noreferrer">Human Resource Machine</a>.
    {t(language, 'privacy.independent')}
  </p>
  <p><a href="https://github.com/atesgoral/hrm-level-data" rel="noreferrer">atesgoral/hrm-level-data</a> · {t(language, 'privacy.levels')}</p>
  <h2>{t(language, 'privacy.game')}</h2>
  <ul>
    {#each tools as [name, repo, purpose]}
      <li>
        <a href={'https://github.com/' + repo} rel="noreferrer">{name}</a> · {t(language, `privacy.${purpose}`)}
        {#if purpose === 'voices'}
          (<a href={asset('babble-engine-LICENSE.txt')} data-sveltekit-reload>{t(language, 'privacy.license')}</a>)
        {/if}
      </li>
    {/each}
  </ul>
</main>

<style>
  main { max-width: 46rem; margin: auto; padding: 1rem 1.25rem 3rem; line-height: 1.6; overflow-wrap: anywhere; }
  nav { display: flex; justify-content: space-between; border-bottom: 1px solid var(--line); }
  nav a { padding: .6rem 0; }
  a { color: var(--mint); text-underline-offset: .2em; }
  a:hover, a:focus-visible { color: var(--cream); }
  h1 { color: var(--cream); line-height: 1.15; margin: 1.25em 0; }
  h2 { font-size: 1.2rem; margin: 1.75em 0 .4em; }
  p, ul { margin: .6em 0; }
  ul { padding-left: 1.2em; }
  li { margin-bottom: .35em; }
  li::marker { color: var(--gold); }
</style>
