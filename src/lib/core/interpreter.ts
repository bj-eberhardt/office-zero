import { jumpTargetIndex, programEnd } from './jumpTargets';
import { value } from './types';
import type {
  EvaluationResult,
  Instruction,
  LevelDefinition,
  MachineSetup,
  MachineState,
  PackageValue,
  Program,
  RunResult,
  SimulationError,
  SimulationEvent,
  Value
} from './types';

const STEP_LIMIT = 10_000;

export function createInitialState(input: readonly PackageValue[], setup: MachineSetup = {}): MachineState {
  const memory: MachineState['memory'] = {};
  for (const [address, data] of Object.entries(setup.initialMemory ?? {})) {
    if (data !== undefined) memory[Number(address)] = value(data);
  }
  return {
    pc: 0,
    hands: null,
    memory,
    memorySlots: setup.memorySlots,
    allowIndirect: setup.allowIndirect,
    inbox: [...input],
    inboxIndex: 0,
    output: [],
    steps: 0,
    status: 'running'
  };
}

function error(code: SimulationError['code'], instructionIndex: number): SimulationError {
  return { code, instructionIndex };
}

function isSimulationError(result: Value | SimulationError): result is SimulationError {
  return 'code' in result;
}

function requireHands(state: MachineState, instructionIndex: number): Value | SimulationError {
  return state.hands ?? error('empty-hands', instructionIndex);
}

function applyArithmetic(op: 'add' | 'sub' | 'mod', hands: Value, operand: Value, instructionIndex: number): Value | SimulationError {
  if (op === 'mod') {
    if (operand.kind !== 'number' || !Number.isInteger(operand.value) || operand.value <= 0) {
      return error('invalid-divisor', instructionIndex);
    }
    if (hands.kind !== 'number' || !Number.isInteger(hands.value)) {
      return error('invalid-value-type', instructionIndex);
    }
    const remainder = hands.value % operand.value;
    const normalized = remainder < 0 ? remainder + operand.value : remainder;
    return value(normalized === 0 ? 0 : normalized);
  }
  if (hands.kind === 'number' && operand.kind === 'number') {
    return value(op === 'add' ? hands.value + operand.value : hands.value - operand.value);
  }
  if (op === 'sub' && hands.kind === 'letter' && operand.kind === 'letter') {
    return value(hands.value.charCodeAt(0) - operand.value.charCodeAt(0));
  }
  return error('invalid-value-type', instructionIndex);
}

function isAvailableAddress(address: unknown, state: MachineState): address is number {
  return typeof address === 'number' && Number.isInteger(address) && address >= 0 && address <= 99
    && (state.memorySlots === undefined || state.memorySlots.includes(address));
}

function addressOf(instruction: Instruction, state: MachineState, events: SimulationEvent[]): number | SimulationError {
  const { operand } = instruction;
  if (isAvailableAddress(operand, state)) return operand;
  if (!operand || typeof operand !== 'object' || operand.mode !== 'indirect' || !state.allowIndirect) {
    return error('invalid-operand', state.pc);
  }
  const pointer = isAvailableAddress(operand.slot, state) ? state.memory[operand.slot] : null;
  if (pointer?.kind !== 'number' || !isAvailableAddress(pointer.value, state)) {
    return error('invalid-indirect-address', state.pc);
  }
  events.push({ type: 'memoryAddressResolved', source: operand.slot, target: pointer.value });
  return pointer.value;
}

function readMemory(state: MachineState, address: number, instructionIndex: number): Value | SimulationError {
  const found = state.memory[address];
  return found ?? error('empty-memory', instructionIndex);
}

function jumpTarget(program: Program, label: Instruction['operand'], index: number): number | SimulationError {
  if (typeof label !== 'string') return error('invalid-jump', index);
  const target = jumpTargetIndex(program.instructions, label);
  if (target >= 0) return target;
  return error('invalid-jump', index);
}

export function step(program: Program, state: MachineState): { state: MachineState; events: SimulationEvent[]; error?: SimulationError } {
  if (state.status !== 'running') return { state, events: [] };
  if (state.steps >= STEP_LIMIT) {
    const failure = error('step-limit', state.pc);
    return { state: { ...state, status: 'failed' }, events: [{ type: 'programFailed', error: failure }], error: failure };
  }

  const instruction = program.instructions[state.pc];
  if (!instruction) {
    const failure = error('program-ended-early', state.pc);
    return { state: { ...state, status: 'failed' }, events: [{ type: 'programFailed', error: failure }], error: failure };
  }

  const next: MachineState = {
    ...state,
    memory: { ...state.memory },
    output: [...state.output],
    steps: state.steps + 1
  };
  const events: SimulationEvent[] = [
    { type: 'instructionExecuted', instructionId: instruction.id, instructionIndex: state.pc, steps: next.steps }
  ];
  const fail = (failure: SimulationError) => {
    next.status = 'failed';
    events.push({ type: 'programFailed', error: failure });
    return { state: next, events, error: failure };
  };

  const advance = () => { next.pc += 1; };

  switch (instruction.op) {
    case 'input': {
      if (next.inboxIndex >= next.inbox.length) {
        next.status = 'completed';
        return { state: next, events };
      }
      next.hands = value(next.inbox[next.inboxIndex++]);
      events.push({ type: 'workerMoved', target: 'input' }, { type: 'valuePickedUp', value: next.hands });
      advance();
      break;
    }
    case 'output': {
      const hands = next.hands;
      if (!hands) return fail(error('empty-output', state.pc));
      next.output.push(hands.value);
      next.hands = null;
      events.push({ type: 'workerMoved', target: 'output' }, { type: 'valueOutput', value: hands });
      advance();
      break;
    }
    case 'store': {
      const hands = requireHands(next, state.pc);
      if (isSimulationError(hands)) return fail(hands);
      const address = addressOf(instruction, state, events);
      if (typeof address !== 'number') return fail(address);
      next.memory[address] = hands;
      events.push({ type: 'workerMoved', target: `memory-${address}` }, { type: 'valueStored', address, value: hands });
      advance();
      break;
    }
    case 'load': {
      const address = addressOf(instruction, state, events);
      if (typeof address !== 'number') return fail(address);
      const loaded = readMemory(next, address, state.pc);
      if (isSimulationError(loaded)) return fail(loaded);
      next.hands = loaded;
      events.push({ type: 'workerMoved', target: `memory-${address}` }, { type: 'valuePickedUp', value: loaded });
      advance();
      break;
    }
    case 'add':
    case 'sub':
    case 'mod': {
      const hands = requireHands(next, state.pc);
      if (isSimulationError(hands)) return fail(hands);
      const address = addressOf(instruction, state, events);
      if (typeof address !== 'number') return fail(address);
      const operand = readMemory(next, address, state.pc);
      if (isSimulationError(operand)) return fail(operand);
      const calculation = applyArithmetic(instruction.op, hands, operand, state.pc);
      if (isSimulationError(calculation)) return fail(calculation);
      next.hands = calculation;
      events.push(
        { type: 'workerMoved', target: `memory-${address}` },
        { type: 'arithmeticPerformed', operation: instruction.op, address, left: hands, right: operand, result: next.hands },
      );
      advance();
      break;
    }
    case 'jump':
    case 'jumpEmpty': {
      if (instruction.op === 'jumpEmpty' && next.inboxIndex < next.inbox.length) {
        advance();
        break;
      }
      const target = jumpTarget(program, instruction.operand, state.pc);
      if (typeof target !== 'number') return fail(target);
      next.pc = target;
      break;
    }
    case 'jumpZero':
    case 'jumpNegative': {
      const hands = requireHands(next, state.pc);
      if (isSimulationError(hands)) return fail(hands);
      const condition = hands.kind === 'number' && (instruction.op === 'jumpZero' ? hands.value === 0 : hands.value < 0);
      if (condition) {
        const target = jumpTarget(program, instruction.operand, state.pc);
        if (typeof target !== 'number') return fail(target);
        next.pc = target;
      } else advance();
      break;
    }
    case 'bumpUp':
    case 'bumpDown': {
      const address = addressOf(instruction, state, events);
      if (typeof address !== 'number') return fail(address);
      const current = readMemory(next, address, state.pc);
      if (isSimulationError(current)) return fail(current);
      if (current.kind !== 'number') return fail(error('invalid-value-type', state.pc));
      const delta = instruction.op === 'bumpUp' ? 1 : -1;
      const changed = current.value + delta;
      next.memory[address] = { kind: 'number', value: changed };
      next.hands = next.memory[address];
      events.push(
        { type: 'workerMoved', target: `memory-${address}` },
        { type: 'valueStored', address, value: next.hands, delta },
        { type: 'handsChanged', value: next.hands },
      );
      advance();
      break;
    }
  }

  if (next.pc === program.instructions.length && instruction.operand === programEnd) {
    if (next.inboxIndex < next.inbox.length) return fail(error('program-ended-early', next.pc));
    next.status = 'completed';
  }
  return { state: next, events };
}

export function run(program: Program, input: readonly PackageValue[], expectedOutput: readonly PackageValue[], onFrame?: (state: MachineState, eventCount: number) => void, setup?: MachineSetup): RunResult {
  let state = createInitialState(input, setup);
  const events: SimulationEvent[] = [];
  while (state.status === 'running') {
    if (state.pc >= program.instructions.length) {
      state = { ...state, status: state.inboxIndex >= state.inbox.length ? 'completed' : 'failed' };
      if (state.status === 'failed') {
        const failure = error('program-ended-early', state.pc);
        events.push({ type: 'programFailed', error: failure });
        return { state, events, error: failure };
      }
      break;
    }
    const result = step(program, state);
    state = result.state;
    events.push(...result.events);
    onFrame?.(state, events.length);
    if (result.error) return { state, events, error: result.error };
    if (state.status === 'completed') break;
  }

  if (state.output.length !== expectedOutput.length || state.output.some((item, index) => item !== expectedOutput[index])) {
    const failure = error('wrong-output', state.pc);
    state = { ...state, status: 'failed' };
    events.push({ type: 'programFailed', error: failure });
    return { state, events, error: failure };
  }
  events.push({ type: 'levelCompleted' });
  return { state, events };
}

export function evaluate(program: Program, level: LevelDefinition): EvaluationResult {
  const runs = level.testCases.map((testCase) => run(program, testCase.input, testCase.expectedOutput, undefined, level));
  const passedCases = runs.filter((result) => !result.error).length;
  const passed = passedCases === runs.length;
  const speed = runs.reduce((total, result, index) =>
    level.testCases[index].benchmark === false ? total : total + result.state.steps, 0);
  return {
    passed,
    passedCases,
    totalCases: runs.length,
    size: program.instructions.length,
    speed,
    sizePassed: level.challenge === undefined || program.instructions.length <= level.challenge.size,
    speedPassed: passed && (level.challenge === undefined || speed <= level.challenge.speed),
    runs
  };
}
