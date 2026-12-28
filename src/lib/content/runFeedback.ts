import type { Language, LevelDefinition, RunResult } from '#lib/core/types';
import { t } from './i18n';

export function firstFailure(language: Language, level: LevelDefinition, runs: RunResult[]) {
  const index = runs.findIndex((run) => run.error !== undefined);
  if (index < 0) return null;
  const { error, state } = runs[index];
  if (!error) return null;
  const test = level.testCases[index];
  const scope = test.hidden ? 'hidden' : 'visible';
  const hintRule = level.feedback?.hints.find((hint) =>
    hint.error === error.code && (hint.test === undefined || hint.test === scope));
  const visibleIndex = level.testCases.findIndex((item) => !item.hidden);
  const visibleRun = runs[visibleIndex];
  const visiblePassed = visibleRun?.state.status === 'completed' && !visibleRun.error;
  const visibleCount = level.testCases[visibleIndex]?.input.length ?? 0;
  const inputCount = test.input.length;
  const processedCount = state.inboxIndex;
  const plural = new Intl.PluralRules(language);
  const packageCount = (count: number) => t(language,
    plural.select(count) === 'one' ? 'feedback.packageCountOne' : 'feedback.packageCountOther', { count });
  const withPackageCount = (count: number) => t(language,
    plural.select(count) === 'one' ? 'feedback.withPackageCountOne' : 'feedback.withPackageCountOther', { count });
  const reasonId = `feedback.${error.code}` as const;
  const feedback = {
    failedTestIndex: test.hidden && visiblePassed ? index : undefined,
    testLabel: t(language, test.hidden ? 'feedback.hiddenTest' : 'feedback.visibleTest'),
    reason: t(language, reasonId),
    context: test.hidden ? t(language, 'feedback.hiddenContext', {
      input: packageCount(inputCount), visible: withPackageCount(visibleCount),
    }) : undefined,
    scope, visibleCount,
    errorCode: error.code,
    reasonId,
    inputCount,
    processedCount,
    exampleLengths: undefined as number[] | undefined,
    hintId: hintRule?.id,
    hint: hintRule?.text[language] ?? hintRule?.text.de,
  };
  if (error.code === 'program-ended-early') {
    if (test.hidden && visiblePassed && visibleCount !== inputCount) {
      const lengths = [...new Set(level.testCases.map(({ input }) => input.length))].sort((a, b) => a - b);
      const exampleLengths = lengths.slice(0, 4);
      const examples = new Intl.ListFormat(language, { type: 'disjunction' }).format(exampleLengths.map(String));
      return {
        ...feedback,
        exampleLengths,
        reasonId: 'feedback.variableInputLength',
        reason: t(language, 'feedback.variableInputLength', { visible: withPackageCount(visibleCount) }),
        context: t(language, 'feedback.variableInputContext', { examples }),
        detail: t(language, 'feedback.variableInputDetail', { input: withPackageCount(inputCount), processed: processedCount }),
      };
    }
    const remaining = inputCount - processedCount;
    const remainingText = plural.select(remaining) === 'one' ? t(language, 'feedback.remainingOne')
      : t(language, 'feedback.remainingOther', { count: remaining });
    const processedText = t(language, 'feedback.processedCount', { input: withPackageCount(inputCount), processed: processedCount });
    return {
      ...feedback,
      detail: `${processedText} ${remainingText}`,
    };
  }
  if (error.code === 'wrong-output') {
    let position = 0;
    while (position < Math.max(test.expectedOutput.length, state.output.length)
      && test.expectedOutput[position] === state.output[position]) position++;
    const missing = t(language, 'feedback.missingOutput');
    return {
      ...feedback,
      detail: t(language, 'feedback.outputDifference', {
        position: position + 1,
        expected: test.expectedOutput[position] ?? missing,
        actual: state.output[position] ?? missing,
      }),
    };
  }
  return {
    ...feedback,
    detail: error.code === 'step-limit' ? undefined : t(language, 'feedback.line', { line: error.instructionIndex + 1 }),
  };
}
