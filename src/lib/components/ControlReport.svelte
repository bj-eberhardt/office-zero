<script lang="ts">
  import { onDestroy } from 'svelte';
  import { parseProgramText, serializeProgramText } from '#lib/core/programText';
  import type { ProgramTextError } from '#lib/core/programText';
  import type { EvaluationResult, Instruction, Language, LevelDefinition, MemoryNames, Program, ProgramComment } from '#lib/core/types';
  import { downloadFile } from '#lib/downloadFile';
  import type { firstFailure } from '#lib/content/runFeedback';
  import { sourceErrorText, t } from '#lib/content/i18n';
  import SpeedTestDetails from './SpeedTestDetails.svelte';

  export let program: Program;
  export let level: LevelDefinition;
  export let result: EvaluationResult | null;
  export let failure: ReturnType<typeof firstFailure>;
  export let language: Language;
  export let onApply: (instructions: Instruction[], comments: ProgramComment[], memoryNames: MemoryNames) => void;

  let draft: string | null = null;
  let error: ProgramTextError | null = null;
  let fileReadError = false;
  let fileInput: HTMLInputElement;
  let revision = 0;
  let textarea: HTMLTextAreaElement;

  $: programComments = program.comments ?? [];
  $: code = serializeProgramText(program.instructions, programComments, program.memoryNames);
  $: dirty = draft !== null && draft !== code;
  $: visibleTest = level.testCases.find((test) => !test.hidden);
  $: outcome = result ? (result.passed ? 'passed' : 'failed') : 'waiting';

  onDestroy(() => { revision += 1; });

  function writeDraft(text: string) {
    revision += 1;
    draft = text;
    error = null;
    fileReadError = false;
  }

  function discard() {
    revision += 1;
    draft = null;
    error = null;
    fileReadError = false;
  }

  function apply() {
    if (draft === null) return;
    const parsed = parseProgramText(draft, level.availableOps, level);
    if (!parsed.ok) {
      error = parsed.error;
      return;
    }
    const nextCode = serializeProgramText(parsed.instructions, parsed.comments, parsed.memoryNames);
    if (nextCode !== code) {
      // Preserve the live machine and instruction IDs for metadata-only imports.
      const sameCode = serializeProgramText(parsed.instructions, parsed.comments) === serializeProgramText(program.instructions, programComments);
      const content = sameCode ? program : parsed;
      onApply(content.instructions, content.comments ?? [], parsed.memoryNames);
    }
    discard();
  }

  async function loadFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    const request = ++revision;
    try {
      const source = await file.text();
      if (request !== revision) return;
      writeDraft(source);
      textarea.focus();
    } catch {
      if (request === revision) fileReadError = true;
    }
  }

  function download() {
    downloadFile(`office-zero-${level.id}.txt`, code, 'text/plain;charset=utf-8');
  }
</script>

<details class="brief-panel" data-testid="control-report">
  <summary class="report-heading" data-testid="control-report-toggle">
    <span>{t(language, 'report')}</span>
    <span class="report-status" data-testid="run-result" data-outcome={outcome}>
      {#if result}
        {result.passedCases}/{result.totalCases} {t(language, 'testCases')}
      {/if}
    </span>
  </summary>
  <div class="report-body" data-testid="control-report-body">
    {#if result}
      <div class="metric-grid">
        <div><small>{t(language, 'commandsMetric')}</small><strong>{result.size} / {level.challenge?.size ?? '—'}</strong></div>
        <div><small>{t(language, 'visibleStepsMetric')}</small><strong data-testid="visible-run-steps" data-steps={result.runs[0].state.steps}>{result.runs[0].state.steps}</strong></div>
      </div>
      {#if result.passed}
        <div class="metric-grid">
          <div>
            <small>{t(language, 'speedTestMetric')}</small>
            <strong data-testid="report-speed-test" data-steps={result.speed}>
              {t(language, 'speedTestScore', { steps: result.speed, limit: level.challenge?.speed ?? '—' })}
            </strong>
          </div>
        </div>
        <SpeedTestDetails {level} {result} {language} />
      {/if}
      {#if failure}
        <p class="error-copy">{failure.reason} {failure.detail ?? ''}</p>
      {/if}
    {:else}
      <p class="muted-copy">{t(language, 'waiting')}</p>
    {/if}

    {#if visibleTest}
      <p class="eyebrow">{t(language, 'visibleTestValues')}</p>
      <div class="metric-grid">
        <div><small>{t(language, 'inputValues')}</small><strong data-testid="report-input-values" data-values={JSON.stringify(visibleTest.input)}>{visibleTest.input.join(' · ') || '—'}</strong></div>
        <div><small>{t(language, 'expectedValues')}</small><strong data-testid="report-expected-values" data-values={JSON.stringify(visibleTest.expectedOutput)}>{visibleTest.expectedOutput.join(' · ') || '—'}</strong></div>
      </div>
    {/if}

    <label class="source-label" for="officezero-program-source" data-testid="program-source-label">{t(language, 'programSource')}</label>
    <textarea
      id="officezero-program-source"
      bind:this={textarea}
      data-testid="officezero-program-source"
      aria-invalid={Boolean(error)}
      aria-describedby={error || fileReadError ? 'officezero-program-source-error' : undefined}
      spellcheck={false}
      rows="8"
      value={draft ?? code}
      on:input={(event) => writeDraft(event.currentTarget.value)}
    ></textarea>
    {#if error || fileReadError}
      <p id="officezero-program-source-error" class="error-copy" role="alert" data-testid="officezero-program-source-error" data-error-code={error?.code ?? 'file-read'} data-line={error?.line}>
        {error ? sourceErrorText(language, error) : t(language, 'fileReadFailed')}
      </p>
    {/if}
    {#if dirty}
      <p class="muted-copy">{t(language, 'draftNotice')}</p>
    {/if}
    <div class="backup-actions">
      <button type="button" class="export-button" data-testid="officezero-program-apply" disabled={!dirty} on:click={apply}>{t(language, 'applySource')}</button>
      <button type="button" class="export-button" data-testid="officezero-program-discard" disabled={draft === null && !fileReadError} on:click={discard}>{t(language, 'discardSource')}</button>
      <button type="button" class="export-button" data-testid="officezero-program-export" disabled={dirty} on:click={download}>{t(language, 'save')}</button>
      <button type="button" class="export-button" data-testid="officezero-program-load" on:click={() => fileInput.click()}>{t(language, 'load')}</button>
      <input type="file" bind:this={fileInput} data-testid="officezero-program-file" accept=".txt,text/plain" hidden on:change={loadFile} />
    </div>
  </div>
</details>

<style>
  .report-heading { cursor: pointer; color: var(--cream); font-weight: 700; }
  .report-status { display: inline-block; margin-inline-start: .55rem; font-size: .73rem; font-weight: 500; color: var(--muted); }
  .report-status[data-outcome='passed'] { color: var(--mint); }
  .report-status[data-outcome='failed'] { color: var(--danger); }
  .report-body { margin-top: .9rem; }
  .source-label { display: block; margin-block: .9rem .35rem; color: var(--cream); font-size: .82rem; }
  textarea {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    padding: .65rem;
    resize: vertical;
    color: var(--ink);
    background: #121d1e;
    border: 1px solid var(--line);
    border-radius: 6px;
    font: .78rem/1.5 ui-monospace, monospace;
    white-space: pre;
  }
  textarea[aria-invalid='true'] { border-color: var(--danger); }
</style>
