<script lang="ts">
  import type { Language } from '#lib/core/types';

  export let language: Language;
</script>

{#if language === 'en'}
  <svg class="language-flag" data-testid="language-flag" data-language="en" viewBox="0 0 60 30" aria-hidden="true">
    <rect width="60" height="30" fill="#012169" />
    <path d="M0 0 60 30M60 0 0 30" stroke="#fff" stroke-width="6" />
    <path d="M0 0 60 30M60 0 0 30" stroke="#c8102e" stroke-width="2.5" />
    <path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10" />
    <path d="M30 0v30M0 15h60" stroke="#c8102e" stroke-width="6" />
  </svg>
{:else}
  <svg class="language-flag" data-testid="language-flag" data-language="de" viewBox="0 0 60 36" aria-hidden="true">
    <rect width="60" height="12" fill="#000" />
    <rect y="12" width="60" height="12" fill="#dd0000" />
    <rect y="24" width="60" height="12" fill="#ffce00" />
  </svg>
{/if}

<style>
  .language-flag { display: block; width: 20px; height: 14px; border-radius: 1px; box-shadow: 0 0 0 1px rgb(255 255 255 / 18%); }
</style>
