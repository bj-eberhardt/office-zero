<script lang="ts">
  import { asset } from '$app/paths';
  import type { CampaignChapter } from '#lib/content/campaign';
  import type { Language } from '#lib/core/types';
  import { t } from '#lib/content/i18n';

  export let chapter: CampaignChapter;
  export let language: Language;
  export let completed: string[];

  $: milestone = completed.includes(chapter.milestone);
  $: receipts = chapter.id === 'costs' ? chapter.levels.filter(({ level }) => completed.includes(level.id)).length : 0;
  $: byline = chapter.id === 'decision' && milestone ? t(language, 'windDownOffice') : chapter.title[language];
</script>

<div class="chapter-shelf" style:--chapter-accent={chapter.accent} data-testid="chapter-motif" data-chapter={chapter.id} data-milestone={milestone} data-receipts={receipts}>
  <div class="prop">
    <img src={asset(`story/${chapter.motif}.png`)} alt="" width="96" height="56" data-testid="chapter-prop-image" />
    {#if receipts}
      <span class="tally" aria-hidden="true" style:--receipt-height={`${Math.min(receipts, 11) * 2}px`}></span>
    {/if}
    {#if milestone}
      {#if chapter.milestoneProp}
        <img class="milestone-prop" src={asset(`story/${chapter.milestoneProp}.png`)} alt="" data-testid="chapter-milestone-prop" />
      {:else}
        <span class={`artifact artifact-${chapter.motif}`} aria-hidden="true"></span>
      {/if}
      <span class="milestone" aria-hidden="true">✓</span>
    {/if}
  </div>
  <details data-testid="chapter-file-note">
    <summary data-testid="open-chapter-file-note">{t(language, 'chapterFileNote')} <span>· {byline}</span></summary>
    <p>{milestone ? chapter.milestoneNote[language] : chapter.note[language]}</p>
  </details>
</div>

<style>
  .chapter-shelf { display: flex; align-items: center; gap: 10px; padding: 4px 12px; border-top: 1px solid var(--line); border-radius: 0 0 13px 13px; background: #182625; }
  .prop { flex: 0 0 96px; position: relative; }
  img { display: block; object-fit: contain; }
  .milestone { position: absolute; right: 3px; bottom: 3px; border-radius: 50%; padding: 1px 5px; background: var(--chapter-accent); color: #162123; font-size: .73rem; }
  .milestone-prop { position: absolute; width: 43px; height: 40px; right: 4px; bottom: 5px; }
  .tally { position: absolute; inset: auto auto 31px 59px; width: 12px; height: var(--receipt-height); background: repeating-linear-gradient(#eddbb6 0 3px, #b6a177 3px 4px); }
  .artifact { position: absolute; pointer-events: none; }
  .artifact-receipt { left: 56%; top: 41%; width: 24%; height: 23%; border: 1px solid #6b3e34; border-radius: 2px; background: #d78871; transform: rotate(7deg); }
  .artifact-costs { left: 64%; top: 58%; width: 18%; height: 19%; border-top: 2px solid #d27e63; background: #f0dbaf; transform: rotate(13deg); }
  .artifact-attachments { left: 23%; top: 57%; width: 16%; height: 13%; border: 1px solid #ead3a5; background: repeating-linear-gradient(#f3dfb2 0 1px, #87704b 1px 2px); transform: rotate(6deg); }
  .artifact-records { left: 53%; top: 49%; width: 25%; height: 23%; border: 1px solid #987a58; background: repeating-linear-gradient(#f3dfb2 0 2px, #be9e72 2px 3px); transform: rotate(-8deg); }
  .artifact-decision { left: 33%; top: 58%; width: 44%; height: 11%; border: 1px solid #675d43; background: #a7d1b3; }
  details { flex: 1; min-width: 0; }
  summary { display: list-item; padding: 12px 0; min-height: 44px; cursor: pointer; color: var(--ink); font-size: .82rem; }
  summary span { color: var(--chapter-accent); }
  p { margin: 0 0 8px; color: var(--muted); line-height: 1.45; font-size: .86rem; }
</style>
