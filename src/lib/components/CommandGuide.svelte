<script lang="ts">
  import { onMount } from 'svelte';
  import Info from '@lucide/svelte/icons/info';
  import { descriptionFor, descriptionKey, labelFor, t } from '#lib/content/i18n';
  import type { Language, OpCode } from '#lib/core/types';

  let { availableOps, language, allowIndirect = false, introduction = false, hintsOnly = false, introHint, additionalHints = [], onDismiss }: {
    availableOps: OpCode[];
    language: Language;
    allowIndirect?: boolean;
    introduction?: boolean;
    hintsOnly?: boolean;
    introHint?: string;
    additionalHints?: string[];
    onDismiss?: () => void;
  } = $props();
  const dialogId = $props.id();
  let dialog: HTMLDialogElement;
  let closeButton: HTMLButtonElement;
  const title = $derived.by(() => {
    if (hintsOnly) return t(language, 'assignmentHintsTitle');
    if (!introduction) return t(language, 'commandGuideTitle');
    if (allowIndirect && !availableOps.length) return t(language, 'indirectAddressTitle');
    return t(language, availableOps.length === 1 ? 'commandIntroTitle' : 'commandsIntroTitle');
  });
  const commands = $derived(
    availableOps
      .map((op) => ({ op, label: labelFor(op) }))
      .sort((first, second) => first.label.localeCompare(second.label, language)),
  );

  onMount(() => {
    if (introduction) {
      dialog.showModal();
      closeButton.focus({ preventScroll: true });
    }
  });
</script>

{#if !introduction}
  <button
    type="button"
    class={hintsOnly ? 'hints-trigger' : 'guide-trigger'}
    data-testid={hintsOnly ? 'assignment-hints-trigger' : 'open-command-guide'}
    aria-label={title}
    title={title}
    aria-haspopup="dialog"
    aria-controls={dialogId}
    onclick={() => {
      dialog.showModal();
      closeButton.focus({ preventScroll: true });
    }}
  >
    {#if hintsOnly}
      <Info size={16} strokeWidth={1.8} aria-hidden="true" focusable="false" />
      {t(language, 'assignmentHintsLink')}
    {:else}
      <Info size={23} strokeWidth={1.7} aria-hidden="true" focusable="false" data-testid="command-guide-icon" />
    {/if}
  </button>
{/if}

<dialog
  bind:this={dialog}
  id={dialogId}
  class="success-modal command-guide"
  data-testid={hintsOnly ? 'assignment-hints-dialog' : introduction ? 'command-intro' : 'command-guide'}
  lang={language}
  aria-labelledby={`${dialogId}-title`}
  onclose={onDismiss}
>
  <h2 id={`${dialogId}-title`}>{title}</h2>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (The scrollable region needs keyboard focus.) -->
  <div class="guide-entries" data-testid="command-guide-entries" role="region" aria-labelledby={`${dialogId}-title`} tabindex="0">
    {#if introduction && introHint}
      <p class="level-intro-hint" data-testid="level-intro-hint">{introHint}</p>
    {/if}
    {#if hintsOnly}
      <p class="hints-dialog-intro" data-testid="hints-dialog-intro">{t(language, 'hintsDialogIntro')}</p>
    {/if}
    {#if (introduction || hintsOnly) && additionalHints.length}
      <div class="additional-hints" data-testid="additional-hints">
        {#each additionalHints as hint, index (index)}
          <details data-testid="additional-hint">
            <summary data-testid="additional-hint-toggle">{t(language, 'additionalHint')} {index + 1}</summary>
            <p data-testid="additional-hint-content">{hint}</p>
          </details>
        {/each}
      </div>
    {/if}
    {#if allowIndirect && !(introduction && introHint)}
      <p class="address-help" data-testid="indirect-address-help">{t(language, 'indirectAddressHelp')}</p>
    {/if}
    {#if !introduction && !hintsOnly}
      <p class="breakpoint-help" data-testid="breakpoint-help">{t(language, 'breakpointHelp')}</p>
    {/if}
    <dl>
      {#each commands as { op, label } (op)}
        <div class="guide-entry" data-testid="command-guide-entry" data-op={op}>
          <dt>{label}</dt>
          <dd data-testid="command-guide-description" data-message-id={descriptionKey(op)}>
            {descriptionFor(language, op)}
          </dd>
        </div>
      {/each}
    </dl>
  </div>
  <form method="dialog">
    <button
      bind:this={closeButton}
      class={introduction ? 'primary-button' : 'secondary-button'}
      data-testid={hintsOnly ? 'close-assignment-hints' : introduction ? 'close-command-intro' : 'close-command-guide'}
    >{t(language, introduction ? 'startAssignment' : 'close')}</button>
  </form>
</dialog>

<style>
  .guide-trigger {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--mint);
  }
  .guide-trigger:hover { color: #162123; background: var(--mint); }
  .guide-trigger:focus-visible { outline: 2px solid var(--mint); outline-offset: 3px; }
  .hints-trigger {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    margin-top: 9px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--mint);
    cursor: pointer;
    font: inherit;
    font-size: .9rem;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .hints-trigger:hover { color: #fff; }
  .hints-trigger:focus-visible { outline: 2px solid var(--mint); outline-offset: 4px; }
  .command-guide {
    width: min(calc(100% - 32px), 540px);
    max-height: calc(100dvh - 32px);
    margin: auto;
  }
  .command-guide[open] {
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .command-guide::backdrop { background: rgb(9 17 18 / .78); }
  .guide-entries { min-height: 0; overflow-y: auto; }
  .guide-entries:focus-visible { outline: 2px solid var(--mint); outline-offset: -2px; }
  .level-intro-hint {
    margin: 12px 0 0;
    padding: 10px 12px;
    border-left: 3px solid var(--mint);
    background: rgb(255 255 255 / .04);
    line-height: 1.45;
  }
  .hints-dialog-intro { margin: 12px 0 0; color: var(--muted); line-height: 1.45; }
  .additional-hints { margin-top: 12px; }
  .additional-hints details { border-bottom: 1px solid var(--line); }
  .additional-hints summary {
    padding: 10px 0;
    color: var(--mint);
    cursor: pointer;
    font-weight: 600;
  }
  .additional-hints summary:focus-visible { outline: 2px solid var(--mint); outline-offset: 2px; }
  .additional-hints p { margin: 0 0 12px; line-height: 1.45; }
  dl { margin: 12px 0 0; }
  .breakpoint-help { margin: 10px 0 0; color: var(--muted); font-size: .86rem; line-height: 1.4; }
  .address-help { margin: 12px 0 0; color: var(--muted); line-height: 1.45; }
  .guide-entry {
    padding: 12px 0;
    border-bottom: 1px solid var(--line);
  }
  dt {
    color: var(--mint);
    font: 500 .82rem 'DM Mono', monospace;
    letter-spacing: .04em;
  }
  dd { margin: 4px 0 0; line-height: 1.45; }
  form { display: flex; flex: none; justify-content: flex-end; margin-top: 12px; }
  @media (min-width: 761px) {
    .command-guide { width: min(calc(100% - 32px), 840px); }
    .breakpoint-help + dl .guide-entry { padding-block: 8px; }
    .guide-entry {
      display: grid;
      grid-template-columns: 9rem minmax(0, 1fr);
      align-items: baseline;
      gap: 16px;
    }
    dd { margin: 0; }
  }
</style>
