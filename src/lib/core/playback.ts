import { createInitialState, run } from './interpreter';
import type { MachineSetup, MachineState, PackageValue, Program, SimulationEvent } from './types';

export type MoveTarget = Extract<SimulationEvent, { type: 'workerMoved' }>['target'];

export type PlaybackFrame = {
  state: MachineState;
  target: MoveTarget | null;
  events: SimulationEvent[];
};

export function makePlaybackFrame(state: MachineState, frameEvents: SimulationEvent[], target: MoveTarget | null): PlaybackFrame {
  for (const event of frameEvents) {
    if (event.type === 'workerMoved') target = event.target;
  }
  return { state, target, events: frameEvents };
}

export function buildPlayback(
  program: Program,
  input: readonly PackageValue[],
  expectedOutput: readonly PackageValue[],
  position: number,
  setup?: MachineSetup,
): { frames: PlaybackFrame[]; frameEnds: Map<number, number>; events: SimulationEvent[] } {
  const initial = createInitialState(input, setup);
  const boundaries: { state: MachineState; end: number }[] = [];
  const visibleRun = run(program, input, expectedOutput, (state, end) => {
    boundaries.push({ state, end });
  }, setup);
  if (boundaries.length === 0) boundaries.push({ state: initial, end: 0 });
  boundaries[boundaries.length - 1] = { state: visibleRun.state, end: visibleRun.events.length };
  const frames: PlaybackFrame[] = [makePlaybackFrame(initial, [], null)];
  let start = 0;
  for (const boundary of boundaries) {
    frames.push(makePlaybackFrame(boundary.state, visibleRun.events.slice(start, boundary.end), frames[frames.length - 1].target));
    start = boundary.end;
  }
  const firstEvent = boundaries[position - 1]?.end ?? 0;
  const frameEnds = new Map(boundaries.slice(position).map(({ end }, index) => [end - firstEvent, position + index + 1]));
  return { frames, frameEnds, events: visibleRun.events.slice(firstEvent) };
}
