import { isPackageValue, opCodes, simulationErrorCodes } from '#lib/core/types';
import type { FeedbackHint, LevelConfig, LevelExample, LevelFact, LocalizedHint, OpCode, PackageValue, TestInput, TestPlan } from '#lib/core/types';
import { inputValues } from './rounds';

const ops = new Set<OpCode>(opCodes);
const levelTextFields = ['title', 'department', 'description', 'objective'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasKnownLocales(value: unknown): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).every((locale) => locale === 'de' || locale === 'en');
}

function validateLevelText(value: unknown, required: boolean) {
  return isRecord(value)
    && Object.entries(value).every(([key, text]) => levelTextFields.includes(key) && isNonEmptyText(text))
    && (!required || levelTextFields.every((field) => Object.hasOwn(value, field)));
}

function validateTranslations(value: unknown) {
  return hasKnownLocales(value) && validateLevelText(value.de, true)
    && (!Object.hasOwn(value, 'en') || validateLevelText(value.en, false));
}

function validateLocalizedHint(value: unknown): value is LocalizedHint {
  return hasKnownLocales(value) && isNonEmptyText(value.de) && isNonEmptyText(value.en);
}

function validateFact(value: unknown): value is LevelFact {
  return isRecord(value)
    && Object.keys(value).every((key) => key === 'title' || key === 'text')
    && hasKnownLocales(value.title) && isNonEmptyText(value.title.de) && isNonEmptyText(value.title.en)
    && hasKnownLocales(value.text) && isNonEmptyText(value.text.de) && isNonEmptyText(value.text.en);
}

function isPackageArray(value: unknown): value is PackageValue[] {
  return Array.isArray(value) && value.every(isPackageValue);
}

function validateExample(value: unknown): value is LevelExample {
  if (!value || typeof value !== 'object') return false;
  const example = value as Partial<LevelExample>;
  return isPackageArray(example.inbox) && isPackageArray(example.outbox);
}

function validateHint(value: unknown): value is FeedbackHint {
  if (!value || typeof value !== 'object') return false;
  const hint = value as Partial<FeedbackHint>;
  return simulationErrorCodes.some((code) => code === hint.error)
    && (hint.test === undefined || hint.test === 'visible' || hint.test === 'hidden')
    && isNonEmptyText(hint.id)
    && hasKnownLocales(hint.text)
    && isNonEmptyText(hint.text.de)
    && (!Object.hasOwn(hint.text, 'en') || isNonEmptyText(hint.text.en));
}

function validateTestPlanLengths(value: Record<string, unknown>, inputMultiple: number) {
  const { visibleLength, hiddenLengths } = value;
  if (typeof visibleLength !== 'number' || !Array.isArray(hiddenLengths) || hiddenLengths.length > 32) return null;

  const lengths = [visibleLength, ...hiddenLengths];
  return lengths.every((length) => typeof length === 'number' && Number.isInteger(length)
    && length > 0 && length <= 64 && length % inputMultiple === 0) ? lengths : null;
}

function validateTestPlanCases(value: Record<string, unknown>, lengths: number[], inputMultiple: number) {
  const { benchmarkInputs, edgeInputs = [] } = value;
  if (!Array.isArray(benchmarkInputs) || benchmarkInputs.length === 0
    || !benchmarkInputs.every((input) => isPackageArray(input) && input.length % inputMultiple === 0)
    || !Array.isArray(edgeInputs) || !edgeInputs.every(isPackageArray)) return false;

  return new Set(lengths).size <= 1 || new Set(benchmarkInputs.map((input) => input.length)).size >= 2;
}

function validateTestInputDefinition(value: unknown): value is TestPlan['input'] {
  if (!isRecord(value)) return false;
  if (value.kind === 'generated') return typeof value.generate === 'function';
  if ((value.kind !== 'integers' && value.kind !== 'choices') || typeof value.unique !== 'boolean') return false;
  if (value.kind === 'integers') {
    return typeof value.min === 'number' && Number.isSafeInteger(value.min)
      && typeof value.max === 'number' && Number.isSafeInteger(value.max)
      && value.min >= -999 && value.max <= 999 && value.min <= value.max;
  }

  return isPackageArray(value.values) && new Set(value.values).size === value.values.length;
}

function validateTestInputValues(input: TestInput, lengths: number[]) {
  const fixedValues = input.fixedValues === undefined ? [] : input.fixedValues;
  const trailingValues = input.trailingValues === undefined ? [] : input.trailingValues;
  if (!isPackageArray(fixedValues) || !isPackageArray(trailingValues)) return false;
  const prescribedValues = [...fixedValues, ...trailingValues];
  const choices = inputValues(input);
  if (prescribedValues.some((value) => !choices.includes(value))) return false;
  const fixed = new Set(prescribedValues);
  const randomChoices = choices.length - fixed.size;
  if (randomChoices < 1 || (input.unique && fixed.size !== prescribedValues.length)) return false;
  return lengths.every((length) => prescribedValues.length < length
    && (!input.unique || length - prescribedValues.length <= randomChoices));
}

function validateTestPlan(value: unknown): value is TestPlan {
  if (!isRecord(value) || typeof value.expectedOutput !== 'function') return false;

  const inputMultiple = value.inputMultiple === undefined ? 1 : value.inputMultiple;
  if (typeof inputMultiple !== 'number' || !Number.isSafeInteger(inputMultiple) || inputMultiple < 1) return false;

  const lengths = validateTestPlanLengths(value, inputMultiple);
  const input = value.input;
  if (!lengths || !validateTestPlanCases(value, lengths, inputMultiple)
    || !validateTestInputDefinition(input)) return false;
  if (input.kind === 'generated') return true;

  return validateTestInputValues(input, lengths);
}

function validateLevelIdentity(level: Partial<LevelConfig>) {
  return typeof level.id === 'string' && typeof level.order === 'number';
}

function validateLevelContent(level: Partial<LevelConfig>) {
  return validateTranslations(level.translations)
    && Array.isArray(level.facts) && level.facts.every(validateFact)
    && (level.introHint === undefined || validateLocalizedHint(level.introHint))
    && (level.additionalHints === undefined
      || (Array.isArray(level.additionalHints) && level.additionalHints.every(validateLocalizedHint)));
}

function validateLevelChallengeAndExamples(level: Partial<LevelConfig>) {
  const challenge = level.challenge;
  return typeof challenge?.size === 'number' && Number.isSafeInteger(challenge.size) && challenge.size >= 0
    && typeof challenge.speed === 'number' && Number.isSafeInteger(challenge.speed) && challenge.speed >= 0
    && Array.isArray(level.examples) && level.examples.length > 0 && level.examples.every(validateExample);
}

function validateLevelOperationsAndMemory(level: Partial<LevelConfig>) {
  const memorySlots = level.memorySlots;
  const grid = level.warehouseGrid;
  if (grid !== undefined && (!isRecord(grid)
    || !Number.isInteger(grid.columns) || grid.columns < 1 || grid.columns > 5
    || !Number.isInteger(grid.rows) || grid.rows < 1 || grid.rows > 5
    || !Array.isArray(memorySlots) || memorySlots.some(address => address >= grid.columns * grid.rows))) return false;
  return Array.isArray(level.availableOps)
    && level.availableOps.every((op) => typeof op === 'string' && ops.has(op as OpCode))
    && Array.isArray(memorySlots)
    && memorySlots.length <= 25
    && new Set(memorySlots).size === memorySlots.length
    && memorySlots.every((address) => Number.isInteger(address) && address >= 0 && address <= 99);
}

function validateInitialMemory(value: unknown, memorySlots: unknown) {
  return value === undefined || (isRecord(value) && Array.isArray(memorySlots)
    && Object.entries(value).every(([address, packageValue]) => /^\d+$/.test(address)
      && String(Number(address)) === address && memorySlots.includes(Number(address)) && isPackageValue(packageValue)));
}

function validateLevelSource(value: unknown) {
  return value === undefined || (isRecord(value) && value.game === 'Human Resource Machine'
    && typeof value.level === 'number' && Number.isSafeInteger(value.level) && value.level > 0
    && typeof value.url === 'string' && value.url.startsWith('https://'));
}

function validateLevelOptions(level: Partial<LevelConfig>) {
  return (level.allowIndirect === undefined || typeof level.allowIndirect === 'boolean')
    && (level.legacy === undefined || typeof level.legacy === 'boolean')
    && (!level.legacy || level.source !== undefined)
    && validateLevelSource(level.source)
    && validateInitialMemory(level.initialMemory, level.memorySlots);
}

function validateLevelFeedback(level: Partial<LevelConfig>) {
  if (level.feedback === undefined) return true;
  if (!isRecord(level.feedback) || !Array.isArray(level.feedback.hints)) return false;

  const hints = level.feedback.hints.filter((hint): hint is FeedbackHint => validateHint(hint));
  return hints.length === level.feedback.hints.length
    && new Set(hints.map(({ id }) => id)).size === hints.length;
}

function validateLevelTestCases(level: Partial<LevelConfig>) {
  return level.testPlan !== undefined
    ? level.testCases === undefined && validateTestPlan(level.testPlan)
    : Array.isArray(level.testCases) && level.testCases.length > 0 && level.testCases[0]?.hidden === false
      && level.testCases.every((test) => test && typeof test.hidden === 'boolean'
        && isPackageArray(test.input) && isPackageArray(test.expectedOutput));
}

export function validateLevel(value: unknown): value is LevelConfig {
  if (!isRecord(value)) return false;
  const level = value as Partial<LevelConfig>;

  return validateLevelIdentity(level)
    && validateLevelContent(level)
    && validateLevelChallengeAndExamples(level)
    && validateLevelOperationsAndMemory(level)
    && validateLevelOptions(level)
    && validateLevelFeedback(level)
    && validateLevelTestCases(level);
}
