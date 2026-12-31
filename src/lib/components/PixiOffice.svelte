<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { AlphaFilter, Application, Container, Graphics, Text, type Ticker } from 'pixi.js';
  import { gsap } from 'gsap';
  import { memoryNameLimit } from '#lib/core/programText';
  import type { InitialMemory, Language, LevelDefinition, MachineState, MemoryNames, OfficeSceneState, PackageValue, SimulationEvent } from '#lib/core/types';
  import { warehouseRows } from '#lib/content/warehouseGrid';
  import { t } from '#lib/content/i18n';
  import type { WorkerVariant } from '#lib/persistence/workerPreference';
  import type { PlaybackSpeed } from '#lib/playbackSpeed';
  import ConveyorBelt, { CONVEYOR_ROLLER_END } from './ConveyorBelt.svelte';
  import { createPneumaticPostArtwork } from './sprites/pneumaticPostArtwork';
  import TextEditDialog from './TextEditDialog.svelte';
  import { createWorkerArtwork } from './sprites/workerArtwork';

  type MoveTarget = Extract<SimulationEvent, { type: 'workerMoved' }>['target'];
  type Snapshot = { state: MachineState; target: MoveTarget | null };

  export let memoryNames: MemoryNames = {};
  export let canEditMemory = true;
  export let onEditMemory: () => void = () => {};
  export let onSaveMemory: (address: number, name: string) => void = () => {};
  export let level: LevelDefinition;
  export let mode: 'game' | 'preview' = 'game';
  export let compact = false;
  export let onPreviewCommand: (command: 'input' | 'output' | null) => void = () => {};
  export let events: SimulationEvent[] = [];
  export let reducedMotion = false;
  export let language: Language = 'de';
  export let running = false;
  export let paused = false;
  export let workerVariant: WorkerVariant = 'male';
  export let onToggleWorkerVariant: () => void = () => {};
  export let showWorkerHint = false;
  export let workerHintSeen = false;
  export let onWorkerHintShown: () => void = () => {};
  export let playbackId = 0;
  export let playbackSpeed: PlaybackSpeed = 1;
  export let onPlaybackComplete: (id: number) => void = () => {};
  export let onEventPlayed: (count: number) => void = () => {};
  export let stopBeforeInstruction: (instructionId: string) => boolean = () => false;
  export let onInstructionStarted: (instructionId: string) => void = () => {};
  export let snapshot: Snapshot | null = null;
  export let rewindFrom: (Snapshot & { events: SimulationEvent[] }) | null = null;

  const compactWidth = level.warehouseGrid ? 1040 : 760;
  const WORLD_WIDTH = compact ? compactWidth : 1200;
  const WORLD_HEIGHT = 580;
  const INPUT_X = compact ? 116 : 138;
  const OUTPUT_X = WORLD_WIDTH - INPUT_X;
  const BELT_WIDTH = 174;
  const INPUT_PICKUP_EDGE = INPUT_X + 96;
  const OUTPUT_DROPOFF_EDGE = OUTPUT_X - 96;
  const INPUT_BOTTOM = 390;
  const OUTPUT_BOTTOM = 390;
  const PIPE_MOUTH_Y = 420;
  const PIPE_TRANSFER_Y = 432;
  const WORKER_HOME = { x: WORLD_WIDTH / 2, y: 430 };
  const OUTPUT_CLIP_TOP = WORLD_HEIGHT * CONVEYOR_ROLLER_END;
  const PACKAGE_HALF_HEIGHT = 18;
  const OUTPUT_EXIT_Y = OUTPUT_CLIP_TOP - PACKAGE_HALF_HEIGHT - 2;
  const OUTPUT_SHIFT_SECONDS = .18;
  const PACKAGE_GAP = 43;
  const HELD_Y = mode === 'preview' ? -106 : -58;
  const CALCULATION_GAP = 58;
  const MAX_VISIBLE = 6;
  const BLINK_INTERVAL = 4700;
  const BLINK_DURATION = 135;
  const WINK_DURATION = 200;
  const WORKER_FADE_HOLD_SECONDS = 2;
  const WORKER_MEMORY_OFFSET_Y = 28;
  const SLOT_POSITIONS = [
    { address: 0, x: 420, y: 205 },
    { address: 1, x: 600, y: 205 },
    { address: 2, x: 780, y: 205 },
    { address: 3, x: 420, y: 335 },
    { address: 4, x: 600, y: 335 },
    { address: 5, x: 780, y: 335 }
  ];
  $: denseMemory = level.memorySlots.length > SLOT_POSITIONS.length;
  $: pneumaticPost = level.environment === 'accounting';
  $: warehouse = level.warehouseGrid ? warehouseRows(level.warehouseGrid) : [];
  $: memorySlots = warehouse.length ? warehouse.flatMap((row, index) =>
    row.map((address, column) => ({
      address,
      x: WORLD_WIDTH / 2 + (column - (row.length - 1) / 2) * (compact ? 114 : 146),
      y: 162 + index * 63,
    }))) : level.memorySlots.map((address, index) => ({
    ...(denseMemory ? { x: 368 + index % 5 * 116, y: 158 + Math.floor(index / 5) * 55 } : SLOT_POSITIONS[index]),
    address,
  }));

  let editingAddress: number | null = null;
  let boardScale = 1;

  function saveName(name: string) {
    if (editingAddress !== null) onSaveMemory(editingAddress, name);
    editingAddress = null;
  }

  let host: HTMLDivElement;
  let workerAnchor: HTMLDivElement;
  let app: Application;
  let world: Container;
  let worker: Container;
  const workerFade = new AlphaFilter();
  let workerFading = false;
  let workerArtwork: ReturnType<typeof createWorkerArtwork> | undefined;
  let anchorX = Number.NaN;
  let anchorY = Number.NaN;
  let blinkElapsed = 0;
  let winkRemaining = 0;
  let motionPreference: MediaQueryList;
  let outputTrack: Container;
  let pipeCovers: Container | undefined;
  let inputPackages: Container[] = [];
  let memoryPackages = new Map<number, Container>();
  let visibleMemory: InitialMemory = {};
  let addressMarks: Graphics | null = null;
  let memoryFrame: Graphics;
  let highlightedMemory: number | null = null;
  let outputPackages: Container[] = [];
  let heldPackage: Container | null = null;
  let calculationPackages: Container | null = null;
  let calculation: [PackageValue, '+' | '−' | '%', PackageValue] | null = null;
  let calculationAnnouncement = '';
  let bumpSign = '';
  let inputCursor = 0;
  let outputCursor = 0;
  let exitingOutputIndex: number | null = null;
  let outputPhase: 'advance' | 'deposit' | null = null;
  let currentTarget: 'input' | 'output' | `memory-${number}` | null = null;
  let eventCursor = 0;
  let playedEvents = 0;
  let appliedPlaybackId = -1;
  let playbackQueue: SimulationEvent[] = [];
  let draining = false;
  let stageStatus: 'paused' | 'running' | 'ready';
  let sceneState: OfficeSceneState;
  let destroyScene: (() => void) | undefined;
  let ready = false;
  let disposed = false;
  let workerHintCheckComplete = false;
  let workerHintRecordPending = false;
  let workerHintVisible = false;
  let workerHintElement: HTMLDivElement;
  let activeBelt: 'input' | 'output' | null = null;
  const cancelledPlayback = Symbol('cancelled playback');
  const animations = new Set<gsap.core.Tween>();

  function textItem(text: string, x: number, y: number, style: Record<string, unknown>) {
    const item = new Text({ text, style });
    item.position.set(x, y);
    return item;
  }

  function packageBox(value: PackageValue, x: number, y: number, variant: 'normal' | 'correct' | 'wrong' | 'operator' = 'normal') {
    const colors = {
      normal: { fill: 0xe9c889, stroke: 0xfff0c5, text: 0x23302d },
      correct: { fill: 0xa9d0ae, stroke: 0xe0f3d9, text: 0x19362d },
      wrong: { fill: 0xe39b7f, stroke: 0xffd0b9, text: 0x44231e },
      operator: { fill: 0x285951, stroke: 0x9fe0d0, text: 0xfff0c5 }
    }[variant];
    const packageContainer = new Container();
    const round = pneumaticPost && variant !== 'operator';
    const shape = new Graphics();
    if (round) {
      shape.circle(1, 3, 21).fill({ color: 0x101715, alpha: .42 })
        .circle(0, 0, 20).fill(colors.fill).stroke({ color: colors.stroke, width: 1.5 })
        .arc(0, 0, 18, .24, 2.82).stroke({ color: 0x503626, width: 3, alpha: .26 })
        .ellipse(-7, -12, 7, 3).fill({ color: 0xfff9df, alpha: .68 });
    } else {
      shape.roundRect(-24, -PACKAGE_HALF_HEIGHT, 48, 2 * PACKAGE_HALF_HEIGHT, 7)
        .fill(colors.fill).stroke({ color: colors.stroke, width: 1.5 });
    }
    const label = new Text({ text: String(value), style: { fill: colors.text, fontSize: round ? 22 : 24, fontWeight: '700', fontFamily: 'monospace' } });
    label.anchor.set(0.5);
    const maxLabelWidth = round ? 34 : 42;
    if (label.width > maxLabelWidth) label.scale.set(maxLabelWidth / label.width);
    packageContainer.addChild(shape, label);
    packageContainer.position.set(x, y);
    return packageContainer;
  }

  function drawOfficeFloor() {
    const left = INPUT_X + 127;
    const right = WORLD_WIDTH - left;
    const width = right - left;
    const floor = new Graphics()
      .roundRect(left, 126, width, 365, 18).fill({ color: 0x000000, alpha: 0.25 })
      .roundRect(left, 116, width, 365, 18).fill(0x29383b).stroke({ color: 0x53676a, width: 2 })
      .roundRect(left + 12, 128, width - 24, 341, 12).fill(0x233336).stroke({ color: 0x3f5154, width: 1 });
    world.addChild(floor);
    const seams = new Graphics();
    for (let x = left + 50; x < right - 25; x += 57) seams.moveTo(x, 137).lineTo(x, 459);
    for (let y = 163; y < 459; y += 57) seams.moveTo(left + 21, y).lineTo(right - 21, y);
    world.addChild(seams.stroke({ color: 0x7c9a9e, width: 1, alpha: .19 }));
    world.addChild(new Graphics().moveTo(left + 20, 402).lineTo(right - 20, 402).moveTo(left + 20, 450).lineTo(right - 20, 450)
      .stroke({ color: 0xc3a574, alpha: .45, width: 2 }));
  }

  function drawMemorySlot(address: number, x: number, y: number) {
    if (warehouse.length && !level.memorySlots.includes(address)) {
      world.addChild(new Graphics().roundRect(x - 52, y - 23, 104, 46, 8).stroke({ color: 0x829895, width: 1 }));
      const number = textItem(String(address), x, y, { fill: 0xb9cacc, fontSize: 23, fontFamily: 'monospace' });
      number.anchor.set(0.5);
      world.addChild(number);
      return;
    }
    const height = denseMemory || warehouse.length ? 46 : 60;
    const slot = new Graphics().roundRect(x - 52, y - height / 2, 104, height, 8).fill(0x172326).stroke({ color: 0x8b9b97, width: 2 });
    world.addChild(slot);
    world.addChild(textItem(String(address), x - 45, y - height / 2 + 5, { fill: 0xb9cacc, fontSize: 15, fontFamily: 'monospace' }));
  }

  function updateWorkerArtwork(variant: WorkerVariant, environment: LevelDefinition['environment']) {
    winkRemaining = workerArtwork && !prefersReducedMotion() ? WINK_DURATION : 0;
    blinkElapsed = 0;
    workerArtwork?.view.destroy({ children: true, context: true });
    workerArtwork = createWorkerArtwork(variant, environment);
    if (mode === 'preview') {
      workerArtwork.view.scale.set(1.55);
      workerArtwork.view.y = -20;
    }
    worker.addChildAt(workerArtwork.view, 0);
    if (winkRemaining) workerArtwork.setExpression('wink');
  }

  function positionWorkerAnchor() {
    const scale = world.scale.x;
    const x = worker.x * scale;
    const y = (worker.y + 2) * scale;
    if (x === anchorX && y === anchorY) return;
    anchorX = x;
    anchorY = y;
    workerAnchor.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }

  function pulseWorker(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !memorySlots.length || workerFading || prefersReducedMotion()) return;
    workerFading = true;
    workerFade.enabled = true;
    gsap.to(workerFade, {
      alpha: .15,
      duration: .24,
      ease: 'sine.inOut',
      repeat: 1,
      repeatDelay: WORKER_FADE_HOLD_SECONDS,
      yoyo: true,
      onComplete: () => {
        workerFade.enabled = false;
        workerFading = false;
      },
    });
  }

  function updateWorkerFrame(ticker: Ticker) {
    positionWorkerAnchor();
    if (!workerArtwork) return;
    if (prefersReducedMotion()) {
      blinkElapsed = 0;
      winkRemaining = 0;
      workerArtwork.setExpression('open');
      return;
    }
    if (winkRemaining > 0) {
      winkRemaining = Math.max(0, winkRemaining - ticker.deltaMS);
      workerArtwork.setExpression(winkRemaining ? 'wink' : 'open');
      return;
    }
    blinkElapsed = paused ? 0 : (blinkElapsed + ticker.deltaMS) % BLINK_INTERVAL;
    workerArtwork.setExpression(blinkElapsed >= BLINK_INTERVAL - BLINK_DURATION ? 'blink' : 'open');
  }

  function visibleInputValues(current = level) {
    return current.testCases[0]?.input ?? [];
  }

  function visibleExpectedValues(current = level) {
    return current.testCases[0]?.expectedOutput ?? [];
  }

  function officeDescription(language: Language, current: LevelDefinition, memory: InitialMemory) {
    const summary = t(language, 'officeSummary', {
      input: visibleInputValues(current).join(', '), output: visibleExpectedValues(current).join(', '),
    });
    if (!current.memorySlots.length) return summary;
    const slots = current.memorySlots.map((slot) => `${slot}: ${memory[slot] ?? t(language, 'emptyMemorySlot')}`);
    const layout = current.warehouseGrid ? t(language, 'warehouseLayout', {
      rows: warehouseRows(current.warehouseGrid).map(row => row.join(', ')).join(' / '),
    }) : '';
    return `${summary} ${layout} ${t(language, 'officeMemorySummary', { memory: slots.join(', ') })}`;
  }

  function initializeState(inputValues: PackageValue[]) {
    const expected = visibleExpectedValues();
    sceneState = {
      inputPackages: inputValues.map((value, index) => ({ id: `input-${index}`, value, lane: 'input', index, status: 'queued' })),
      outputPackages: [],
      expectedOutput: expected,
      heldValue: null,
      activeTarget: null,
      inputConsumed: 0,
      outputProduced: 0
    };
  }

  function resetVisualState() {
    activeBelt = null;
    for (const animation of animations) animation.kill();
    clearCalculation();
    calculationAnnouncement = '';
    addressMarks?.destroy();
    addressMarks = null;
    if (heldPackage) {
      heldPackage.parent?.removeChild(heldPackage);
      heldPackage.destroy({ children: true });
    }
    memoryPackages.forEach((item) => {
      item.parent?.removeChild(item);
      item.destroy({ children: true });
    });
    outputPackages.forEach((item) => {
      item.parent?.removeChild(item);
      item.destroy({ children: true });
    });
    inputCursor = 0;
    outputCursor = 0;
    exitingOutputIndex = null;
    outputPhase = null;
    markTarget(null);
    heldPackage = null;
    memoryPackages.clear();
    visibleMemory = {};
    outputPackages = [];
    inputPackages.forEach((item) => {
      if (!item.destroyed) item.destroy({ children: true });
    });
    const values = visibleInputValues();
    inputPackages = values.map(drawInputPackage);
    if (worker) worker.position.set(WORKER_HOME.x, WORKER_HOME.y);
    initializeState(values);
  }

  function drawInputPackage(value: PackageValue, index: number) {
    const item = packageBox(value, INPUT_X, INPUT_BOTTOM - Math.min(index, MAX_VISIBLE) * PACKAGE_GAP);
    item.visible = index < MAX_VISIBLE;
    world.addChildAt(item, world.getChildIndex(worker));
    return item;
  }

  function drawMemoryPackage(address: number, value: PackageValue) {
    const origin = targetPosition(`memory-${address}`);
    memoryPackages.get(address)?.destroy({ children: true });
    const item = packageBox(value, origin.x, origin.y);
    world.addChildAt(item, world.getChildIndex(worker));
    memoryPackages.set(address, item);
    visibleMemory = { ...visibleMemory, [address]: value };
    return item;
  }

  function restoreSnapshot(frame: Snapshot) {
    const { state, target } = frame;
    markTarget(target);
    if (target) {
      const { x, y } = workerStop(target);
      worker.position.set(x, y);
    }
    inputCursor = state.inboxIndex;
    inputPackages.forEach((item, index) => {
      const position = index - inputCursor;
      item.visible = position >= 0 && position < MAX_VISIBLE;
      item.y = INPUT_BOTTOM - position * PACKAGE_GAP;
    });
    for (const [address, value] of Object.entries(state.memory)) {
      if (value) drawMemoryPackage(Number(address), value.value);
    }
    if (state.hands) showHeldValue(state.hands.value);
    outputCursor = state.output.length;
    const start = Math.max(0, outputCursor - MAX_VISIBLE);
    outputPackages = state.output.slice(start).map((value, index, visible) => {
      const variant = value === visibleExpectedValues()[start + index] ? 'correct' : 'wrong';
      const item = packageBox(value, OUTPUT_X, OUTPUT_BOTTOM - (visible.length - 1 - index) * PACKAGE_GAP, variant);
      outputTrack.addChild(item);
      return item;
    });
  }

  function prefersReducedMotion() {
    return reducedMotion || motionPreference.matches;
  }

  function tween(target: object, vars: gsap.TweenVars) {
    if (disposed) return Promise.reject(cancelledPlayback);
    if (prefersReducedMotion()) {
      gsap.set(target, { ...vars, duration: 0, delay: 0 });
      return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
      const animation = gsap.to(target, {
        ...vars,
        paused,
        onComplete: () => { animations.delete(animation); resolve(); },
        onInterrupt: () => { animations.delete(animation); reject(cancelledPlayback); },
      });
      animation.timeScale(playbackSpeed);
      animations.add(animation);
    });
  }

  function pause(duration: number) {
    return tween({}, { duration: duration / 1000 });
  }

  function targetPosition(target: 'input' | 'output' | `memory-${number}`) {
    const reach = mode === 'preview' ? 178 : pneumaticPost ? 150 : 137;
    if (target === 'input') return { x: INPUT_X + reach, y: WORKER_HOME.y };
    if (target === 'output') return { x: OUTPUT_X - reach, y: WORKER_HOME.y };
    const address = Number(target.replace('memory-', ''));
    return memorySlots.find((slot) => slot.address === address) ?? { x: 600, y: 300 };
  }

  function markTarget(target: MoveTarget | null) {
    currentTarget = target;
    highlightedMemory = target?.startsWith('memory-') ? Number(target.slice(7)) : null;
    if (!memoryFrame) return;
    memoryFrame.visible = highlightedMemory !== null;
    if (target && memoryFrame.visible) {
      const slot = targetPosition(target);
      memoryFrame.position.set(slot.x, slot.y);
    }
  }

  function workerStop(target: MoveTarget | null) {
    if (!target) return WORKER_HOME;
    const position = targetPosition(target);
    if (!target.startsWith('memory-')) return position;
    return { x: position.x, y: position.y + WORKER_MEMORY_OFFSET_Y };
  }

  async function walkTo(target: MoveTarget | null) {
    const { x, y } = workerStop(target);
    const duration = mode === 'preview' ? .7 : .32;
    await tween(worker, { x, y, duration, ease: 'power2.inOut' });
  }

  async function moveWorker(target: MoveTarget) {
    markTarget(target);
    sceneState.activeTarget = target;
    await walkTo(target);
  }

  function transferPoint(lane: 'input' | 'output') {
    if (lane === 'input') return pneumaticPost
      ? { x: INPUT_X, y: PIPE_TRANSFER_Y }
      : { x: INPUT_PICKUP_EDGE, y: INPUT_BOTTOM };
    return pneumaticPost
      ? { x: OUTPUT_X, y: PIPE_TRANSFER_Y }
      : { x: OUTPUT_DROPOFF_EDGE, y: OUTPUT_BOTTOM };
  }

  async function rewindSnapshot(from: NonNullable<typeof rewindFrom>, to: Snapshot, id: number) {
    try {
      await pause(65);
      if (from.state.inboxIndex > to.state.inboxIndex && heldPackage) {
        const item = heldPackage;
        world.addChild(item);
        item.position.set(worker.x, worker.y + HELD_Y);
        const waiting = inputPackages.slice(inputCursor, inputCursor + MAX_VISIBLE);
        await Promise.all([
          tween(item, { ...transferPoint('input'), duration: .14, ease: 'power2.in' }),
          ...waiting.map((node, index) => tween(node, { y: INPUT_BOTTOM - (index + 1) * PACKAGE_GAP, duration: .18 })),
        ]);
        await tween(item, { x: INPUT_X, y: INPUT_BOTTOM, duration: .14, ease: 'power1.out' });
      } else if (from.state.output.length > to.state.output.length && outputPackages.length) {
        const item = outputPackages[outputPackages.length - 1];
        world.addChild(item);
        await tween(item, { ...transferPoint('output'), duration: .11, ease: 'power2.in' });
        await Promise.all([
          tween(item, { x: worker.x, y: worker.y + HELD_Y, duration: .11, ease: 'power1.out' }),
          ...outputPackages.slice(0, -1).map((node) => tween(node, { y: node.y + PACKAGE_GAP, duration: OUTPUT_SHIFT_SECONDS })),
        ]);
      } else {
        const store = from.events.find((event) => event.type === 'valueStored');
        const stored = store && memoryPackages.get(store.address);
        if (stored) {
          await tween(stored, { alpha: 0, duration: .2, ease: 'power2.inOut' });
        } else if (heldPackage && from.events.some((event) =>
          event.type === 'arithmeticPerformed' || event.type === 'valuePickedUp' || event.type === 'handsChanged',
        )) {
          await tween(heldPackage.scale, { x: .79, y: .79, duration: .18, ease: 'sine.inOut' });
        } else {
          await pause(125);
        }
      }

      const { x, y } = workerStop(to.target);
      if (worker.x !== x || worker.y !== y) await walkTo(to.target);
      if (disposed || id !== appliedPlaybackId) return;
      resetVisualState();
      restoreSnapshot(to);
      onPlaybackComplete(id);
    } catch (error) {
      if (error !== cancelledPlayback) throw error;
    }
  }

  async function pickUpInput(value: PackageValue) {
    const packageNode = inputPackages[inputCursor];
    if (!packageNode) return;
    activeBelt = 'input';
    await tween(packageNode, { ...transferPoint('input'), duration: .14, ease: 'power1.in' });
    await tween(packageNode, { x: worker.x, y: worker.y + HELD_Y, duration: .14, ease: 'power2.out' });
    world.removeChild(packageNode);
    worker.addChild(packageNode);
    packageNode.position.set(0, HELD_Y);
    heldPackage?.destroy({ children: true });
    heldPackage = packageNode;
    inputCursor += 1;
    sceneState.inputConsumed = inputCursor;
    sceneState.heldValue = value;
    const remaining = inputPackages.slice(inputCursor, inputCursor + MAX_VISIBLE);
    remaining.forEach((item) => { item.visible = true; });
    await Promise.all(remaining.map((item, index) => tween(item, { y: INPUT_BOTTOM - index * PACKAGE_GAP, duration: 0.18, ease: 'power1.inOut' })));
    activeBelt = null;
  }

  function showHeldValue(value: PackageValue) {
    heldPackage?.destroy({ children: true });
    heldPackage = packageBox(value, 0, HELD_Y);
    worker.addChild(heldPackage);
    sceneState.heldValue = value;
  }

  function clearCalculation() {
    calculationPackages?.destroy({ children: true });
    calculationPackages = null;
    calculation = null;
    bumpSign = '';
  }

  async function animateBump(address: number, delta: 1 | -1, result: PackageValue) {
    const sign = delta === 1 ? '+1' : '-1';
    calculationAnnouncement = `${visibleMemory[address]} ${sign} = ${result}`;
    if (prefersReducedMotion()) return;

    const badge = packageBox(sign, 0, HELD_Y, 'operator');
    worker.addChild(badge);
    calculationPackages = badge;
    bumpSign = sign;
    if (heldPackage) heldPackage.visible = false;
    try {
      await tween(badge, { y: HELD_Y - 14, duration: .45, ease: 'power1.out' });
    } finally {
      if (calculationPackages === badge) clearCalculation();
    }
  }

  async function animateCalculation(event: Extract<SimulationEvent, { type: 'arithmeticPerformed' }>) {
    const operator = ({ add: '+', sub: '−', mod: '%' } as const)[event.operation];
    const result = event.result.value;
    const equation = `${event.left.value} ${operator} ${event.right.value} = ${result}`;
    if (prefersReducedMotion()) {
      showHeldValue(result);
      calculationAnnouncement = equation;
      return;
    }

    const group = new Container();
    group.position.y = HELD_Y;
    const left = packageBox(event.left.value, 0, 0);
    const sign = packageBox(operator, 0, 0, 'operator');
    const right = packageBox(event.right.value, 0, 0);
    sign.alpha = 0;
    group.addChild(sign, left, right);
    worker.addChild(group);
    calculationPackages = group;
    if (heldPackage) heldPackage.visible = false;

    try {
      await Promise.all([
        tween(left, { x: -CALCULATION_GAP, duration: .16, ease: 'power2.out' }),
        tween(sign, { alpha: 1, duration: .16 }),
        tween(right, { x: CALCULATION_GAP, duration: .16, ease: 'power2.out' }),
      ]);
      if (calculationPackages !== group) return;
      calculation = [event.left.value, operator, event.right.value];
      await pause(260);
      if (calculationPackages !== group) return;
      await Promise.all([
        tween(left, { x: 0, alpha: 0, duration: .16, ease: 'power2.in' }),
        tween(sign, { alpha: 0, duration: .16, ease: 'power2.in' }),
        tween(right, { x: 0, alpha: 0, duration: .16, ease: 'power2.in' }),
      ]);
      if (calculationPackages !== group) return;
      showHeldValue(result);
      calculationAnnouncement = equation;
    } finally {
      if (calculationPackages === group) clearCalculation();
    }
  }

  async function storeValue(address: number, value: PackageValue) {
    const stored = drawMemoryPackage(address, value);
    stored.alpha = 0;
    await tween(stored, { alpha: 1, duration: .2, ease: 'power2.out' });
    sceneState.activeTarget = `memory-${address}`;
  }

  async function advanceOutputBelt() {
    if (!outputPackages.length) return;
    activeBelt = 'output';
    outputPhase = 'advance';
    const full = outputPackages.length === MAX_VISIBLE;
    if (full) exitingOutputIndex = outputCursor - MAX_VISIBLE;
    await Promise.all(outputPackages.map((item, index) => {
      if (full && index === 0) {
        const duration = (item.y - OUTPUT_EXIT_Y) / PACKAGE_GAP * OUTPUT_SHIFT_SECONDS;
        return tween(item, { y: OUTPUT_EXIT_Y, duration, ease: 'none' });
      }
      return tween(item, { y: item.y - PACKAGE_GAP, duration: OUTPUT_SHIFT_SECONDS, ease: 'none' });
    }));
    if (full) outputPackages.shift()?.destroy({ children: true });
    exitingOutputIndex = null;
    activeBelt = null;
  }

  async function outputValue(value: PackageValue) {
    await advanceOutputBelt();
    outputPhase = 'deposit';
    const expected = sceneState.expectedOutput[outputCursor];
    const correct = value === expected;
    const variant = correct ? 'correct' : 'wrong';
    if (heldPackage) {
      worker.removeChild(heldPackage);
      heldPackage.destroy({ children: true });
      heldPackage = null;
    }
    sceneState.heldValue = null;
    const outputNode = packageBox(value, worker.x, worker.y + HELD_Y, variant);
    if (pipeCovers) world.addChildAt(outputNode, world.getChildIndex(pipeCovers));
    else world.addChild(outputNode);
    outputPackages.push(outputNode);
    await tween(outputNode, { ...transferPoint('output'), duration: .11, ease: 'power1.in' });
    await tween(outputNode, { x: OUTPUT_X, y: OUTPUT_BOTTOM, duration: .11, ease: 'power2.out' });
    outputTrack.addChild(outputNode);
    outputPhase = null;
    sceneState.outputPackages.push({ id: `output-${outputCursor}`, value, lane: 'output', index: outputCursor, status: correct ? 'correct' : 'wrong' });
    sceneState.outputProduced = outputCursor + 1;
    outputCursor += 1;
  }

  async function highlightAddress(source: number, target: number) {
    const from = targetPosition(`memory-${source}`);
    const to = targetPosition(`memory-${target}`);
    const marks = new Graphics()
      .roundRect(from.x - 55, from.y - 33, 110, 66, 10).stroke({ color: 0xe7b369, width: 3 })
      .roundRect(to.x - 51, to.y - 29, 102, 58, 8).stroke({ color: 0x82d2c2, width: 3 });
    addressMarks = marks;
    world.addChild(marks);
    try {
      await tween(marks, { alpha: .65, duration: .28 });
    } finally {
      if (addressMarks === marks) {
        marks.destroy();
        addressMarks = null;
      }
    }
  }

  async function animateEvent(event: SimulationEvent) {
    if (event.type === 'instructionExecuted') {
      calculationAnnouncement = '';
      onInstructionStarted(event.instructionId);
      await pause(65);
      return;
    }
    if (event.type === 'workerMoved') {
      await moveWorker(event.target);
      return;
    }
    if (event.type === 'memoryAddressResolved') {
      await highlightAddress(event.source, event.target);
      return;
    }
    if (event.type === 'valuePickedUp') {
      if (currentTarget === 'input') await pickUpInput(event.value.value);
      else showHeldValue(event.value.value);
      return;
    }
    if (event.type === 'handsChanged') {
      showHeldValue(event.value.value);
      return;
    }
    if (event.type === 'arithmeticPerformed') {
      await animateCalculation(event);
      return;
    }
    if (event.type === 'valueStored') {
      if (event.delta !== undefined) await animateBump(event.address, event.delta, event.value.value);
      await storeValue(event.address, event.value.value);
      return;
    }
    if (event.type === 'valueOutput') {
      await outputValue(event.value.value);
      return;
    }
    if (event.type === 'programFailed') {
      await pause(120);
      return;
    }
    if (event.type === 'levelCompleted') {
      await pause(180);
    }
  }

  async function drainPlayback() {
    if (draining || paused || !playbackQueue.length) return;
    draining = true;
    const id = appliedPlaybackId;
    try {
      while (playbackQueue.length && !paused && !disposed && id === appliedPlaybackId) {
        const next = playbackQueue[0];
        if (next.type === 'instructionExecuted' && stopBeforeInstruction(next.instructionId)) {
          // Leave the instruction queued until the parent's pause reaches the stage.
          await tick();
          return;
        }
        const event = playbackQueue.shift();
        if (event) {
          await animateEvent(event);
          if (!disposed && id === appliedPlaybackId) onEventPlayed(++playedEvents);
        }
      }
      if (!playbackQueue.length && !disposed && id === appliedPlaybackId) onPlaybackComplete(id);
    } catch (error) {
      if (error !== cancelledPlayback) throw error;
    } finally {
      draining = false;
      if (playbackQueue.length && !disposed) void drainPlayback();
    }
  }

  function enqueueEvents(nextEvents: SimulationEvent[]) {
    playbackQueue = [...playbackQueue, ...nextEvents];
    void drainPlayback();
  }

  async function previewPackages() {
    const input = visibleInputValues();
    if (!input.length) return;
    try {
      while (!disposed && !prefersReducedMotion()) {
        for (const value of input) {
          onPreviewCommand('input');
          await moveWorker('input');
          await pickUpInput(value);
          await pause(450);
          onPreviewCommand('output');
          await moveWorker('output');
          await outputValue(value);
          await pause(650);
        }
        onPreviewCommand(null);
        await tween(worker, { ...WORKER_HOME, duration: .45, ease: 'power2.inOut' });
        resetVisualState();
      }
    } catch (error) {
      if (error !== cancelledPlayback) throw error;
    }
  }

  async function initialize() {
    app = new Application();
    await app.init({ backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(window.devicePixelRatio, 2) });
    if (disposed) {
      app.destroy(true, { children: true, texture: true });
      return;
    }
    host.appendChild(app.canvas);
    app.canvas.setAttribute('aria-hidden', 'true');
    app.canvas.dataset.testid = 'office-canvas';
    world = new Container();
    app.stage.addChild(world);

    const fitWorld = () => {
      app.renderer.resize(host.clientWidth, host.clientHeight);
      const scale = Math.min(app.screen.width / WORLD_WIDTH, app.screen.height / WORLD_HEIGHT);
      world.scale.set(scale);
      if (mode === 'preview') {
        if (ready && reducedMotion) app.render();
        return;
      }
      if (level.memorySlots.length) boardScale = scale;
      workerAnchor.style.width = `${66 * scale}px`;
      workerAnchor.style.height = `${86 * scale}px`;
      workerAnchor.style.setProperty('--worker-hint-max-width', `${WORLD_WIDTH * scale * .4}px`);
      positionWorkerAnchor();
    };
    const resizeObserver = new ResizeObserver(fitWorld);
    resizeObserver.observe(host);
    drawOfficeFloor();
    memorySlots.forEach((slot) => drawMemorySlot(slot.address, slot.x, slot.y));
    const frameHeight = denseMemory || warehouse.length ? 46 : 60;
    memoryFrame = new Graphics().roundRect(-54, -frameHeight / 2 - 2, 108, frameHeight + 4, 9)
      .stroke({ color: 0xffd28a, width: 4 });
    memoryFrame.visible = false;
    world.addChild(memoryFrame);

    worker = new Container({ ...WORKER_HOME });
    workerFade.enabled = false;
    worker.filters = [workerFade];
    world.addChild(worker);
    outputTrack = new Container();
    const outputMask = new Graphics().rect(0, OUTPUT_CLIP_TOP, WORLD_WIDTH, WORLD_HEIGHT - OUTPUT_CLIP_TOP).fill(0xffffff);
    world.addChild(outputTrack, outputMask);
    outputTrack.mask = outputMask;

    const pneumaticArtwork = pneumaticPost ? createPneumaticPostArtwork() : undefined;
    if (pneumaticArtwork) {
      pipeCovers = new Container();
      for (const [label, x, color] of [['INPUT', INPUT_X, 0xffd28a], ['OUTPUT', OUTPUT_X, 0xb1e5d8]] as const) {
        const { cradle, cover } = pneumaticArtwork.pipe(x, OUTPUT_CLIP_TOP - 8, PIPE_MOUTH_Y);
        const nameplate = new Graphics()
          .roundRect(x - 53, OUTPUT_CLIP_TOP - 43, 106, 28, 6).fill(0x303a33).stroke({ color: 0x9d784a, width: 1.5 });
        const title = textItem(label, x, OUTPUT_CLIP_TOP - 28, { fill: color, fontSize: 18, fontWeight: '800', fontFamily: 'monospace' });
        title.anchor.set(.5);
        world.addChildAt(cradle, world.getChildIndex(worker));
        pipeCovers.addChild(nameplate, title, cover);
      }
      world.addChild(pipeCovers);
    }
    fitWorld();
    if (mode === 'game') app.ticker.add(updateWorkerFrame);

    destroyScene = () => {
      resizeObserver.disconnect();
      gsap.killTweensOf(workerFade);
      workerFade.destroy();
      workerArtwork?.view.destroy({ children: true, context: true });
      app.destroy(true, { children: true, texture: true });
      pneumaticArtwork?.destroy();
    };
    ready = true;
    if (mode === 'preview') {
      updateWorkerArtwork(workerVariant, level.environment);
      resetVisualState();
      if (reducedMotion) {
        app.stop();
        app.render();
      } else {
        void previewPackages();
      }
    }
  }

  onMount(() => {
    motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    void initialize();
    return () => {
      disposed = true;
      playbackQueue = [];
      for (const animation of animations) animation.kill();
      clearCalculation();
      destroyScene?.();
    };
  });

  $: for (const animation of animations) {
    animation.timeScale(playbackSpeed).paused(paused);
  }

  $: stageStatus = paused ? 'paused' : running || draining || rewindFrom ? 'running' : 'ready';

  $: if (workerHintSeen) workerHintCheckComplete = true;
  $: if (!showWorkerHint) workerHintVisible = false;
  $: if (ready && showWorkerHint && !workerHintSeen && !workerHintCheckComplete && !workerHintRecordPending) {
    workerHintVisible = true;
    workerHintRecordPending = true;
    void tick().then(() => {
      requestAnimationFrame(() => {
        workerHintRecordPending = false;
        if (
          workerHintVisible
          && showWorkerHint
          && document.visibilityState === 'visible'
          && workerHintElement?.isConnected
          && workerHintElement.getClientRects().length > 0
        ) {
          workerHintCheckComplete = true;
          onWorkerHintShown();
        }
      });
    });
  }

  $: if (ready && mode === 'game') updateWorkerArtwork(workerVariant, level.environment);

  $: if (ready && mode === 'game' && playbackId !== appliedPlaybackId) {
    appliedPlaybackId = playbackId;
    playbackQueue = [];
    eventCursor = events.length;
    playedEvents = 0;
    resetVisualState();
    if (snapshot && rewindFrom) {
      restoreSnapshot(rewindFrom);
      void rewindSnapshot(rewindFrom, snapshot, playbackId);
    } else if (snapshot) restoreSnapshot(snapshot);
    else {
      for (const [address, value] of Object.entries(level.initialMemory ?? {})) {
        if (value !== undefined) drawMemoryPackage(Number(address), value);
      }
    }
    if (events.length) enqueueEvents(events);
  }

  $: if (ready && playbackId === appliedPlaybackId && events.length > eventCursor) {
    const nextEvents = events.slice(eventCursor);
    eventCursor = events.length;
    enqueueEvents(nextEvents);
  }

  $: if (ready && !paused) void drainPlayback();
</script>

<div
  class="office-stage"
  style:aspect-ratio={`${WORLD_WIDTH} / ${WORLD_HEIGHT}`}
  style:--belt-width={`${BELT_WIDTH / WORLD_WIDTH * 100}%`}
  data-testid="office-stage"
  data-compact={compact}
  data-warehouse-positions={warehouse.length ? JSON.stringify(memorySlots) : undefined}
  data-warehouse-rows={warehouse.length ? JSON.stringify(warehouse) : undefined}
  data-walkthrough-anchor="office"
  data-transport={pneumaticPost ? 'pneumatic-post' : 'conveyor'}
  data-animation-speed={playbackSpeed}
  data-input-packages={JSON.stringify(visibleInputValues(level))}
  data-memory-slots={JSON.stringify(level.memorySlots)}
  data-memory-values={JSON.stringify(visibleMemory)}
  data-output-count={outputCursor}
  data-exiting-output={exitingOutputIndex}
  data-output-phase={outputPhase}
  data-calculation={calculation ? JSON.stringify(calculation) : ''}
  data-held-value={JSON.stringify(sceneState?.heldValue ?? null)}
  data-worker-target={currentTarget ?? ''}
  data-highlighted-memory={highlightedMemory ?? ''}
  data-bump={bumpSign}
>
  {#if !pneumaticPost}
    <ConveyorBelt
      lane="input"
      center={`${INPUT_X / WORLD_WIDTH * 100}%`}
      transferCenter={`${INPUT_BOTTOM / WORLD_HEIGHT * 100}%`}
      transferLabel={t(language, 'pickup')}
      active={!paused && activeBelt === 'input'}
      {playbackSpeed}
      {reducedMotion}
    />
    <ConveyorBelt
      lane="output"
      center={`${OUTPUT_X / WORLD_WIDTH * 100}%`}
      transferCenter={`${OUTPUT_BOTTOM / WORLD_HEIGHT * 100}%`}
      transferLabel={t(language, 'dropoff')}
      active={!paused && activeBelt === 'output'}
      {playbackSpeed}
      {reducedMotion}
    />
  {/if}
  <div
    class="canvas-layer"
    data-testid="office-scene-label"
    bind:this={host}
    role="img"
    aria-label={officeDescription(language, level, visibleMemory)}
  ></div>
  {#if mode === 'game' && canEditMemory && level.memorySlots.length}
    <div class="memory-controls" style:transform={`scale(${boardScale})`}>
      {#each memorySlots as { address, x, y } (address)}
        {#if level.memorySlots.includes(address)}
          {@const name = memoryNames[address] ?? ''}
          {@const title = t(language, 'memoryNameTitle', { address })}
          <button
            type="button"
            class="memory-slot"
            class:dense={denseMemory && !warehouse.length}
            class:warehouse-slot={warehouse.length > 0}
            data-testid="board-memory-{address}"
            data-name={name}
            aria-label={[title, name, visibleMemory[address] ?? t(language, 'emptyMemorySlot')].filter((part) => part !== '').join(', ')}
            style:left="{x}px"
            style:top="{y}px"
            style:height={denseMemory || warehouse.length ? '46px' : '60px'}
            on:click={() => {
              onEditMemory();
              editingAddress = address;
            }}
          >
            {#if name}<span>{name}</span>{/if}
          </button>
        {/if}
      {/each}
    </div>
    {#if editingAddress !== null}
      <TextEditDialog
        {language}
        singleLine
        title={t(language, 'memoryNameTitle', { address: editingAddress })}
        initial={memoryNames[editingAddress] ?? ''}
        limit={memoryNameLimit}
        onCancel={() => editingAddress = null}
        onSave={saveName}
        onRemove={memoryNames[editingAddress] ? () => saveName('') : undefined}
      />
    {/if}
  {/if}
  {#if mode === 'game'}
  <div class="worker-anchor" class:with-hint={workerHintVisible} bind:this={workerAnchor}>
    <button
      type="button"
      class="worker-control"
      hidden={!ready}
      data-testid="office-worker"
      data-variant={workerVariant}
      data-fading={workerFading}
      on:pointerenter={pulseWorker}
      data-environment={level.environment}
      aria-label={t(language, 'femaleWorker')}
      aria-pressed={workerVariant === 'female'}
      title={t(language, 'switchWorker')}
      aria-describedby={workerHintVisible ? 'worker-hint' : undefined}
      on:click={() => { workerHintVisible = false; onToggleWorkerVariant(); }}
    ></button>
    {#if workerHintVisible}
      <div id="worker-hint" class="worker-hint" data-testid="worker-hint" bind:this={workerHintElement} role="tooltip">{t(language, 'workerHint')}</div>
    {/if}
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (Long output lists must be keyboard scrollable.) -->
  <div class="goal" data-testid="stage-goal" data-walkthrough-anchor="goal" tabindex="0"><span>{t(language, 'target')}</span> {visibleExpectedValues(level).join(' · ') || '—'}</div>
  <div class="stage-caption" data-testid="stage-status" data-status={stageStatus}>{t(language, stageStatus)}</div>
  {/if}
</div>
<output class="calculation-announcement">{calculationAnnouncement}</output>

<style>
  .calculation-announcement {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .office-stage {
    position: relative;
    min-height: 0;
    height: auto;
    background: radial-gradient(ellipse at 50% 30%, #2a3c40, #111b20 76%);
  }
  .canvas-layer { position: absolute; inset: 0; pointer-events: none; }
  .memory-controls { position: absolute; top: 0; left: 0; transform-origin: top left; pointer-events: none; }
  .memory-slot {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 104px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    cursor: pointer;
    pointer-events: auto;
  }
  .memory-slot:hover, .memory-slot:focus-visible { outline: 3px solid var(--mint); }
  .memory-slot span {
    position: absolute;
    top: -6px;
    right: 3px;
    max-width: 72px;
    padding: 0 3px;
    border-radius: 2px;
    background: #a9b8af;
    color: #1b2929;
    font: 13px/15px monospace;
    white-space: pre;
    overflow: hidden;
  }
  .memory-slot.warehouse-slot span { top: -11px; }
  .memory-slot.dense span { top: -8px; line-height: 13px; }
  .worker-anchor {
    position: absolute;
    top: 0;
    left: 0;
    min-width: 44px;
    min-height: 44px;
    pointer-events: none;
  }
  .worker-anchor.with-hint { z-index: 1; }
  .worker-control {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 9px;
    padding: 0;
    background: transparent;
    cursor: pointer;
    touch-action: manipulation;
    pointer-events: auto;
  }
  .worker-control:focus-visible { outline: 2px solid #f4cf90; outline-offset: 2px; }
  .worker-hint {
    position: absolute;
    bottom: calc(100% + 10px);
    left: 50%;
    transform: translateX(-50%);
    width: max-content;
    max-width: var(--worker-hint-max-width);
    padding: 9px 13px;
    border: 1px solid var(--gold);
    border-radius: 9px;
    color: var(--ink);
    background: var(--panel-light);
    box-shadow: 0 5px 16px #07101199;
    font-size: clamp(.72rem, 1.15vw, .88rem);
    text-align: center;
    pointer-events: none;
  }
  .worker-hint::after {
    position: absolute;
    bottom: -6px;
    left: calc(50% - 6px);
    width: 10px;
    height: 10px;
    transform: rotate(45deg);
    border-right: 1px solid var(--gold);
    border-bottom: 1px solid var(--gold);
    background: var(--panel-light);
    content: '';
  }
  .stage-caption { inset: 5% 0 auto; text-align: center; }
  .goal {
    position: absolute;
    top: 79%;
    bottom: 2%;
    right: 2%;
    width: 19%;
    text-align: center;
    color: #e8dec9;
    font: 600 clamp(.63rem, 1.15vw, .93rem)/1.35 ui-monospace, monospace;
    overflow-wrap: anywhere;
    overflow-y: auto;
  }
  .goal span { display: block; color: var(--gold); }
</style>
