<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import { t } from '#lib/content/i18n';
  import type PixiOffice from './PixiOffice.svelte';

  const props: ComponentProps<typeof PixiOffice> = $props();
  const language = $derived(props.language ?? 'de');
  let scene = $state(import('./PixiOffice.svelte'));
</script>

{#await scene}
  <div class="office-stage pending" role="status">{t(language, 'office.loading')}</div>
{:then module}
  <module.default {...props} />
{:catch}
  <div class="office-stage pending" role="alert">
    {t(language, 'office.loadError')}
    <button class="secondary-button" onclick={() => scene = import('./PixiOffice.svelte')}>{t(language, 'profiles.retry')}</button>
  </div>
{/await}

<style>
  .pending {
    display: grid;
    place-content: center;
    gap: .75rem;
    aspect-ratio: var(--office-width, 1200) / 580;
    min-height: 0;
    color: var(--muted);
  }
</style>
