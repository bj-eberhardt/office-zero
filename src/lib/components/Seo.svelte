<script lang="ts">
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';

  export let language: Language;
  export let privacy = false;

  const site: string = import.meta.env.PUBLIC_SITE_URL;
  $: paths = privacy ? { de: 'datenschutz/', en: 'privacy/' } : { de: '', en: 'en/' };
  $: canonical = site + paths[language];
  $: title = privacy ? t(language, 'privacy.title') + ' · Office Zero' : t(language, 'pageTitle');
  $: description = t(language, privacy ? 'privacy.description' : 'pageDescription');
  $: game = {
    '@context': 'https://schema.org',
    '@type': ['VideoGame', 'WebApplication'],
    name: 'Office Zero',
    description,
    inLanguage: language,
    genre: language === 'de' ? 'Programmier-Puzzle' : 'Programming puzzle',
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    browserRequirements: 'JavaScript, IndexedDB',
    ...(site && { url: canonical, image: site + 'office-zero.jpg' })
  };
</script>

<svelte:head>
  <title>{title}</title>
  <meta name="description" data-testid="page-description" content={description} />
  <meta property="og:title" content={title} />
  <meta property="og:description" content={description} />
  <meta property="og:site_name" content="Office Zero" />
  <meta property="og:type" content="website" />
  <meta property="og:locale" content={language === 'de' ? 'de_DE' : 'en_US'} />
  {#if site}
    <link rel="canonical" href={canonical} />
    <link rel="alternate" hreflang="de" href={site + paths.de} />
    <link rel="alternate" hreflang="en" href={site + paths.en} />
    <link rel="alternate" hreflang="x-default" href={site + paths.de} />
    <meta property="og:url" content={canonical} />
    <meta property="og:image" content={site + 'office-zero.jpg'} />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content={t(language, 'previewAlt')} />
    <meta name="twitter:card" content="summary_large_image" />
  {/if}
  {#if !privacy}
    {@html '<script type="application/ld+json" data-testid="game-schema">' + JSON.stringify(game).replaceAll('<', '\\u003c') + '</script>'}
  {/if}
</svelte:head>
