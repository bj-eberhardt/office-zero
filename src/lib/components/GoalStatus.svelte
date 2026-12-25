<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import X from '@lucide/svelte/icons/x';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';

  export let language: Language;
  export let passed: boolean;

  $: label = t(language, passed ? 'fulfilled' : 'notFulfilled');
</script>

<span class="goal-status" class:passed role="img" aria-label={label} title={label} data-testid="goal-status" data-passed={passed}>
  {#if passed}
    <Check size={16} strokeWidth={2.5} aria-hidden="true" />
  {:else}
    <X size={16} strokeWidth={2.5} aria-hidden="true" />
  {/if}
</span>

<style>
  .goal-status { display: inline-grid; place-items: center; vertical-align: middle; color: #ff918e; }
  .goal-status.passed { color: var(--mint); }
</style>
