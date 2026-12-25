<script lang="ts">
  import { t } from '#lib/content/i18n';
  import type { EvaluationResult, Language, LevelDefinition } from '#lib/core/types';

  export let level: LevelDefinition;
  export let result: EvaluationResult;
  export let language: Language;

  $: cases = level.testCases.flatMap((test, index) => test.benchmark === false ? [] : [{
    input: test.input,
    steps: result.runs[index].state.steps,
  }]);
  $: calculation = cases.length > 1 ? `${cases.map(({ steps }) => steps).join(' + ')} = ${result.speed}` : result.speed;
</script>

<details class="speed-test-details">
  <summary data-testid="speed-test-toggle">
    {t(language, cases.length === 1 ? 'speedTestOneRun' : 'speedTestRuns', { count: cases.length })}
    <span aria-hidden="true"> · </span>
    <strong class="speed-test-calculation" data-testid="speed-test-calculation">
      {t(language, result.speed === 1 ? 'speedStepsOne' : 'speedStepsOther', { steps: calculation })}
    </strong>
  </summary>
  <ol>
    {#each cases as { input, steps }}
      <li data-testid="speed-test-case" data-input={JSON.stringify(input)} data-steps={steps}>
        <span>{input.join(' · ') || t(language, 'speedTestEmptyInput')}</span>
        <strong>{t(language, steps === 1 ? 'speedStepsOne' : 'speedStepsOther', { steps })}</strong>
      </li>
    {/each}
  </ol>
</details>

<style>
  .speed-test-details { margin-block: .6rem; font-size: .79rem; }
  summary { cursor: pointer; color: var(--cream); }
  .speed-test-calculation { color: var(--gold); }
  ol { padding-inline-start: 1.5rem; margin-block: .4rem 0; }
  li { padding-block: .25rem; }
  li > span { overflow-wrap: anywhere; }
  li > strong { color: var(--gold); margin-inline-start: .45rem; white-space: nowrap; }
</style>
