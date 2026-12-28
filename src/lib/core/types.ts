export type PackageValue = number | string;
export type Value = { kind: 'number'; value: number } | { kind: 'letter'; value: string };
export type MemoryOperand = number | { mode: 'indirect'; slot: number };
export type InitialMemory = Readonly<Partial<Record<number, PackageValue>>>;
export type Language = 'de' | 'en';
export type LocalizedText = Record<Language, string>;

export interface LevelFact {
  title: LocalizedText;
  text: LocalizedText;
}

export const opCodes = [
  'input', 'output', 'store', 'load', 'add', 'sub', 'mod',
  'jump', 'jumpZero', 'jumpNegative', 'jumpEmpty', 'bumpUp', 'bumpDown',
] as const;
export type OpCode = typeof opCodes[number];

export const commandLabels: Readonly<Record<OpCode, string>> = {
  input: 'INPUT',
  output: 'OUTPUT',
  store: 'STORE',
  load: 'LOAD',
  add: 'ADD',
  sub: 'SUB',
  mod: 'MOD',
  jump: 'JUMP',
  jumpZero: 'JUMP ZERO',
  jumpNegative: 'JUMP NEGATIVE',
  jumpEmpty: 'JUMP EMPTY',
  bumpUp: 'BUMP UP',
  bumpDown: 'BUMP DOWN',
};

export function needsMemoryOperand(op: OpCode): boolean {
  return ['store', 'load', 'add', 'sub', 'mod', 'bumpUp', 'bumpDown'].includes(op);
}

export interface Instruction {
  id: string;
  op: OpCode;
  operand?: MemoryOperand | string;
  jumpLabel?: string;
  beforeCommentId?: string;
}

export interface ProgramComment {
  id: string;
  text: string;
  beforeInstructionId?: string;
}

export type MemoryNames = Record<number, string>;

export interface ProgramSnapshot {
  memoryNames?: MemoryNames;
  instructions: Instruction[];
  comments: ProgramComment[];
}

export interface Program {
  id: string;
  levelId: string;
  instructions: Instruction[];
  comments?: ProgramComment[];
  memoryNames?: MemoryNames;
  editHistory?: { undo: ProgramSnapshot[]; redo: ProgramSnapshot[] };
  updatedAt: number;
}

export interface TestCase {
  input: PackageValue[];
  expectedOutput: PackageValue[];
  hidden: boolean;
  benchmark?: boolean;
}

export interface LevelExample {
  inbox: PackageValue[];
  outbox: PackageValue[];
}

export interface LevelChallenge {
  size: number;
  speed: number;
}

export type TestInput = { unique: boolean; fixedValues?: PackageValue[]; trailingValues?: PackageValue[] } & (
  | { kind: 'integers'; min: number; max: number }
  | { kind: 'choices'; values: PackageValue[] }
);

export interface TestPlan {
  input: TestInput | { kind: 'generated'; generate: (length: number, draw: (count: number) => number) => PackageValue[] };
  expectedOutput: (input: readonly PackageValue[], initialMemory: InitialMemory) => PackageValue[];
  inputMultiple?: number;
  visibleLength: number;
  hiddenLengths: number[];
  benchmarkInputs: PackageValue[][];
  edgeInputs?: PackageValue[][];
}

export interface LevelText {
  title: string;
  department: string;
  description: string;
  objective: string;
}

export interface LocalizedHint {
  de: string;
  en: string;
}

export interface LevelDefinition {
  id: string;
  order: number;
  translations: { de: LevelText } & Partial<Record<Exclude<Language, 'de'>, Partial<LevelText>>>;
  facts: LevelFact[];
  introHint?: LocalizedHint;
  additionalHints?: LocalizedHint[];
  availableOps: OpCode[];
  unlocks: OpCode[];
  warehouseGrid?: { columns: number; rows: number };
  memorySlots: number[];
  initialMemory?: InitialMemory;
  allowIndirect?: boolean;
  legacy?: boolean;
  source?: { game: 'Human Resource Machine'; level: number; url: string };
  testCases: TestCase[];
  feedback?: { hints: FeedbackHint[] };
  challenge?: LevelChallenge;
  environment: 'mailroom' | 'archive' | 'accounting' | 'filter';
}

export type LevelConfig = Omit<LevelDefinition, 'testCases'> & {
  challenge: LevelChallenge;
  examples: LevelExample[];
} & (
  | { testCases: TestCase[]; testPlan?: never }
  | { testPlan: TestPlan; testCases?: never }
);

export type ConveyorPackageStatus =
  | 'queued'
  | 'moving'
  | 'held'
  | 'delivered'
  | 'correct'
  | 'wrong';

export interface ConveyorPackageView {
  id: string;
  value: PackageValue;
  lane: 'input' | 'output';
  index: number;
  status: ConveyorPackageStatus;
}

export interface OfficeSceneState {
  inputPackages: ConveyorPackageView[];
  outputPackages: ConveyorPackageView[];
  expectedOutput: PackageValue[];
  heldValue: PackageValue | null;
  activeTarget: 'input' | 'output' | `memory-${number}` | null;
  inputConsumed: number;
  outputProduced: number;
}

export type MachineSetup = Partial<Pick<LevelDefinition, 'initialMemory' | 'allowIndirect' | 'memorySlots'>>;

export interface MachineState {
  pc: number;
  hands: Value | null;
  memory: Record<number, Value | null>;
  memorySlots?: readonly number[];
  allowIndirect?: boolean;
  inbox: PackageValue[];
  inboxIndex: number;
  output: PackageValue[];
  steps: number;
  status: 'running' | 'completed' | 'failed';
}

export const simulationErrorCodes = [
  'empty-hands', 'empty-output', 'empty-memory', 'invalid-operand', 'invalid-jump',
  'invalid-indirect-address', 'invalid-value-type', 'invalid-divisor', 'wrong-output', 'program-ended-early', 'step-limit',
] as const;

export type SimulationErrorCode = typeof simulationErrorCodes[number];

export interface FeedbackHint {
  id: string;
  error: SimulationErrorCode;
  test?: 'visible' | 'hidden';
  text: { de: string } & Partial<Record<Exclude<Language, 'de'>, string>>;
}

export interface SimulationError {
  code: SimulationErrorCode;
  instructionIndex: number;
}

export type SimulationEvent =
  | { type: 'instructionExecuted'; instructionId: string; instructionIndex: number; steps: number }
  | { type: 'workerMoved'; target: 'input' | 'output' | `memory-${number}` }
  | { type: 'memoryAddressResolved'; source: number; target: number }
  | { type: 'valuePickedUp'; value: Value }
  | { type: 'valueStored'; address: number; value: Value; delta?: 1 | -1 }
  | { type: 'handsChanged'; value: Value }
  | { type: 'arithmeticPerformed'; operation: 'add' | 'sub' | 'mod'; address: number; left: Value; right: Value; result: Value }
  | { type: 'valueOutput'; value: Value }
  | { type: 'programFailed'; error: SimulationError }
  | { type: 'levelCompleted' };

export interface RunResult {
  state: MachineState;
  events: SimulationEvent[];
  error?: SimulationError;
}

export interface EvaluationResult {
  passed: boolean;
  passedCases: number;
  totalCases: number;
  size: number;
  speed: number;
  sizePassed: boolean;
  speedPassed: boolean;
  runs: RunResult[];
}
export function value(data: PackageValue): Value {
  return typeof data === 'number' ? { kind: 'number', value: data } : { kind: 'letter', value: data };
}

export function isPackageValue(data: unknown): data is PackageValue {
  return Number.isSafeInteger(data) || (typeof data === 'string' && /^[A-Z]$/.test(data));
}

export function formatMemoryOperand(operand?: MemoryOperand): string {
  if (typeof operand === 'object') return `[${operand.slot}]`;
  return String(operand ?? '—');
}
