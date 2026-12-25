import { describe, expect, it } from 'vitest';
import { buildPlayback } from './playback';
import type { Program } from './types';

const program = (instructions: Program['instructions']): Program => ({
  id: 'test', levelId: 'test', instructions, updatedAt: 0,
});

describe('playback frames', () => {
  const copy = program([
    { id: 'read', op: 'input' },
    { id: 'write', op: 'output' },
  ]);

  it('keeps each instruction in its own frame and attaches completion to the last one', () => {
    const playback = buildPlayback(copy, [1], [1], 0);

    expect(playback.frames.map((frame) => frame.events.map(({ type }) => type))).toEqual([
      [],
      ['instructionExecuted', 'workerMoved', 'valuePickedUp'],
      ['instructionExecuted', 'workerMoved', 'valueOutput', 'levelCompleted'],
    ]);
    expect(playback.frames.map((frame) => frame.target)).toEqual([null, 'input', 'output']);
    expect(playback.events).toEqual(playback.frames.flatMap((frame) => frame.events));
    expect(playback.frameEnds).toEqual(new Map([[3, 1], [7, 2]]));
  });

  it('returns one failure frame when the program ends before the first instruction', () => {
    const playback = buildPlayback(program([]), [1], [], 0);

    expect(playback.frames).toHaveLength(2);
    expect(playback.frames[0].events).toEqual([]);
    expect(playback.frames[1].state.status).toBe('failed');
    expect(playback.frames[1].events.map(({ type }) => type)).toEqual(['programFailed']);
    expect(playback.events).toEqual(playback.frames[1].events);
  });

  it('places a wrong result on the last frame and resumes from the remaining events', () => {
    const fromStart = buildPlayback(copy, [1], [2], 0);
    const resumed = buildPlayback(copy, [1], [2], 1);

    expect(fromStart.frames.at(-1)?.events.map(({ type }) => type)).toEqual([
      'instructionExecuted', 'workerMoved', 'valueOutput', 'programFailed',
    ]);
    expect(resumed.frames).toEqual(fromStart.frames);
    expect(resumed.events.map(({ type }) => type)).toEqual(['instructionExecuted', 'workerMoved', 'valueOutput', 'programFailed']);
    expect(resumed.frameEnds).toEqual(new Map([[4, 2]]));
  });
});
