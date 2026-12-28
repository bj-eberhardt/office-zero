<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '#lib/content/i18n';
  import type { Language } from '#lib/core/types';
  import { trapDialogTab } from './dialogFocus';

  export let language: Language;
  export let title: string;
  export let initial: string;
  export let limit: number;
  export let singleLine = false;
  export let onSave: (value: string) => void;
  export let onCancel: () => void;
  export let onRemove: (() => void) | undefined;

  const kind = singleLine ? 'memory-name' : 'comment';
  let dialog: HTMLDialogElement;
  let draft = Array.from(initial).slice(0, limit).join('');
  $: count = Array.from(draft).length;

  onMount(() => {
    dialog.showModal();
    dialog.querySelector<HTMLElement>('input, textarea')?.focus();
    const element = dialog;
    return () => element.close();
  });

  function updateDraft(event: Event) {
    const field = event.currentTarget as HTMLInputElement | HTMLTextAreaElement;
    draft = Array.from(field.value.replace(/[\r\n]+/g, ' ')).slice(0, limit).join('');
    field.value = draft;
  }

  function save() {
    if (draft.trim()) onSave(singleLine ? draft.trim() : draft);
  }
</script>

<dialog
  bind:this={dialog}
  class="comment-dialog"
  data-testid="{kind}-dialog"
  aria-labelledby="{kind}-dialog-title"
  on:cancel|preventDefault={onCancel}
  on:keydown={trapDialogTab}
>
  <h2 id="{kind}-dialog-title">{title}</h2>
  {#if singleLine}
    <input
      data-testid="memory-name-input"
      aria-label={title}
      value={draft}
      on:input={updateDraft}
      on:keydown={(event) => {
        if (event.key === 'Enter' && !event.isComposing) {
          event.preventDefault();
          save();
        }
      }}
    />
  {:else}
    <textarea
      data-testid="comment-dialog-textarea"
      aria-label={title}
      placeholder={t(language, 'commentPlaceholder')}
      rows="6"
      value={draft}
      on:input={updateDraft}
    ></textarea>
  {/if}
  <div class="comment-character-count" data-testid="{kind}-character-count">
    {singleLine ? t(language, 'memoryRemaining', { count: limit - count }) : t(language, 'commentCharacterCount', { count, limit })}
  </div>
  <div class="comment-dialog-actions">
    {#if onRemove}
      <button type="button" class="secondary-button" data-testid="delete-{kind}" on:click={onRemove}>
        {t(language, singleLine ? 'removeMemoryName' : 'removeComment')}
      </button>
    {/if}
    <button type="button" class="secondary-button" data-testid="cancel-{kind}" on:click={onCancel}>{t(language, 'cancelComment')}</button>
    <button type="button" class="primary-button" data-testid="save-{kind}" disabled={!draft.trim()} on:click={save}>{t(language, 'saveComment')}</button>
  </div>
</dialog>

<style>
  .comment-dialog::backdrop { background: rgb(5 12 13 / 78%); }
  .comment-dialog {
    box-sizing: border-box;
    margin: auto;
    max-height: calc(100dvh - 40px);
    width: min(520px, calc(100% - 40px));
    padding: 22px;
    color: var(--cream);
    background: #1c2a29;
    border: 1px solid #52645d;
    border-radius: 12px;
    box-shadow: 0 18px 70px rgb(0 0 0 / 55%);
    overflow: auto;
  }
  .comment-dialog h2 { margin: 0 0 12px; font-size: 1.15rem; }
  .comment-dialog textarea { min-height: 150px; resize: vertical; }
  .comment-dialog input, .comment-dialog textarea {
    box-sizing: border-box;
    width: 100%;
    padding: 10px;
    color: var(--ink);
    background: #121d1e;
    border: 1px solid var(--line);
    border-radius: 6px;
    font: .85rem/1.5 ui-monospace, monospace;
  }
  .comment-character-count { margin-top: 5px; color: var(--muted); font: .68rem 'DM Mono', monospace; text-align: right; }
  .comment-dialog-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; margin-top: 14px; }
</style>
