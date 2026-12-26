<script lang="ts">
  import { trapDialogTab } from '#lib/components/dialogFocus';
  import { firstFailure } from '#lib/content/runFeedback';
  import { t } from '#lib/content/i18n';
  import type { EvaluationResult, Language, LevelDefinition } from '#lib/core/types';
  import GoalStatus from './GoalStatus.svelte';
  import SpeedTestDetails from './SpeedTestDetails.svelte';

  export let result: EvaluationResult;
  export let failure: ReturnType<typeof firstFailure>;
  export let level: LevelDefinition;
  export let language: Language;
  export let nextLevelPreview: { id: string; title: string } | null;
  export let nextLevelLabel: string;
  export let continueLabel: string;
  export let onClose: () => void;
  export let onUseTestData: () => void;
  export let onContinue: () => void;

  let dialog: HTMLDialogElement;
  let heading: HTMLHeadingElement;
  let pointerDownOutside = false;

  export function showModal() {
    dialog.showModal();
    heading.focus();
  }

  function qualityLabel() {
    if (result.sizePassed && result.speedPassed) return t(language, 'qualityPerfect');
    if (result.sizePassed || result.speedPassed) return t(language, 'qualitySolid');
    return t(language, 'qualityPassed');
  }

  function isOutsideDialog(event: MouseEvent) {
    if (event.target !== dialog) return false;
    const { left, top, right, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  }

  function dismissFromBackdrop(event: MouseEvent) {
    const backdropClick = pointerDownOutside && isOutsideDialog(event);
    pointerDownOutside = false;
    if (backdropClick) onClose();
  }
</script>

<dialog
  bind:this={dialog}
  class="success-modal result-dialog"
  class:failure-modal={!result.passed}
  data-testid={result.passed ? 'success-dialog' : 'failure-dialog'}
  data-test-scope={failure?.scope}
  data-error-code={failure?.errorCode}
  data-visible-input-count={failure?.visibleCount}
  aria-labelledby="result-title"
  lang={language}
  on:cancel|preventDefault={onClose}
  on:keydown={trapDialogTab}
  on:pointerdown={(event) => { pointerDownOutside = isOutsideDialog(event); }}
  on:click={dismissFromBackdrop}
>
  <span class="eyebrow">{result.passed ? t(language, 'successTitle') : failure?.testLabel}</span>
  <h2 id="result-title" data-testid="result-title" tabindex="-1" bind:this={heading}>{result.passed ? qualityLabel() : t(language, 'failedTitle')}</h2>
  {#if result.passed}
    <button class="modal-close" data-testid="close-success-dialog" aria-label={t(language, 'close')} on:click={onClose}>×</button>
    <p class="success-intro">{t(language, 'successSubtitle')}</p>

    <div class="success-summary">
      <div><small>{t(language, 'testCases')}</small><strong>{result.passedCases} / {result.totalCases}</strong></div>
      <div><small>{t(language, 'commandsMetric')}</small><strong>{result.size}</strong></div>
      <div><small>{t(language, 'visibleStepsMetric')}</small><strong data-testid="visible-run-steps" data-steps={result.runs[0].state.steps}>{result.runs[0].state.steps}</strong></div>
    </div>

    <div class="challenge-heading">{t(language, 'extraChallenges')}</div>
    <div class="challenge-list">
      <div class:passed={result.sizePassed} class:missed={!result.sizePassed} class="challenge-row" data-testid="challenge-size" data-count={result.size} data-target={level.challenge?.size} data-passed={result.sizePassed}>
        <span>{t(language, 'commandsMetric')}</span>
        <strong>{result.size} / {level.challenge?.size ?? '—'}</strong>
        <GoalStatus {language} passed={result.sizePassed} />
      </div>
      <div class:passed={result.speedPassed} class:missed={!result.speedPassed} class="challenge-row" data-testid="challenge-speed" data-count={result.speed} data-target={level.challenge?.speed} data-passed={result.speedPassed}>
        <span>{t(language, 'speedTestMetric')}</span>
        <strong>{t(language, 'speedTestScore', { steps: result.speed, limit: level.challenge?.speed ?? '—' })}</strong>
        <GoalStatus {language} passed={result.speedPassed} />
      </div>
    </div>
    <SpeedTestDetails {level} {result} {language} />

    {#if nextLevelPreview}
      <div class="unlock-callout">
        <span class="unlock-icon">✓</span>
        <div>
          <strong>{nextLevelLabel}</strong>
          <small data-testid="next-level-preview" data-level-id={nextLevelPreview.id}>{nextLevelPreview.title}</small>
        </div>
      </div>
    {/if}
    <div class="modal-actions">
      <button class="secondary-button" on:click={onClose}>{t(language, 'close')}</button>
      <button class="primary-button" data-testid={nextLevelPreview ? 'next-level' : 'open-final-story-scene'} on:click={onContinue}>{continueLabel} →</button>
    </div>
  {:else if failure}
    <p class="success-intro">{result.passedCases} / {result.totalCases} {t(language, 'testCases')}</p>
    <p data-testid="failure-reason" data-message-id={failure.reasonId}><strong>{failure.reason}</strong></p>
    {#if failure.context}<p data-testid="failure-context" data-example-lengths={JSON.stringify(failure.exampleLengths)}>{failure.context}</p>{/if}
    {#if failure.detail}<p data-testid="failure-detail" data-input-count={failure.inputCount} data-processed-count={failure.processedCount}>{failure.detail}</p>{/if}
    {#if failure.hint}<p class="failure-hint" data-testid="failure-hint" data-message-id={failure.hintId}>{failure.hint}</p>{/if}
    <div class="modal-actions">
      <button class="secondary-button" data-testid="close-failure-dialog" on:click={onClose}>{t(language, 'close')}</button>
      {#if failure.failedTestIndex !== undefined}
        <button class="primary-button" data-testid="use-test-data" on:click={onUseTestData}>{t(language, 'feedback.useTestData')}</button>
      {/if}
    </div>
  {/if}
</dialog>
