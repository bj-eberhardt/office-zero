import type { MouthShape, RenderResult } from 'babble-engine';
import type { StoryVoiceRequest } from './babble';

export function readingTime(text: string) {
  return Math.max(3_500, Math.min(11_000, 1_800 + Array.from(text).length / 14 * 1_000));
}

type Voice = Pick<RenderResult, 'pcm' | 'sampleRate' | 'duration' | 'mouth'>;

export function createStoryVoicePlayer(
  context: AudioContext,
  onMouth: (shape: MouthShape) => void,
  onEnded: () => void,
) {
  const worker = new Worker(new URL('./babble.worker.ts', import.meta.url), { type: 'module' });
  const queue: Array<(voice: Voice | null) => void> = [];
  let cached: { key: string; promise: Promise<Voice | null> } | undefined;
  let failed = false;

  worker.onmessage = ({ data }: MessageEvent<Voice | null>) => queue.shift()?.(data);
  worker.onerror = () => {
    failed = true;
    for (const resolve of queue.splice(0)) resolve(null);
  };

  function preload(request: StoryVoiceRequest) {
    const key = JSON.stringify(request);
    if (cached?.key === key) return cached.promise;
    if (failed) return Promise.resolve(null);
    const promise = new Promise<Voice | null>((resolve) => {
      queue.push(resolve);
      worker.postMessage(request);
    });
    cached = { key, promise };
    return promise;
  }

  let generation = 0;
  let paused = false;
  let source: AudioBufferSourceNode | undefined;
  let result: Voice | undefined;
  let offset = 0;
  let started = 0;
  let frame = 0;
  let cue = 0;

  function position() {
    return offset + context.currentTime - started;
  }

  function animate() {
    if (!result || !source) return;
    const time = position();
    while (cue < result.mouth.length && result.mouth[cue].time <= time) {
      onMouth(result.mouth[cue++].shape);
    }
    frame = requestAnimationFrame(animate);
  }

  function pause() {
    paused = true;
    if (frame) cancelAnimationFrame(frame);
    if (source) {
      offset = position();
      source.onended = null;
      source.stop();
      source.disconnect();
      source = undefined;
    }
    onMouth('X');
  }

  function stop() {
    generation++;
    pause();
    result = undefined;
    offset = cue = 0;
  }

  function resume() {
    paused = false;
    if (!result || source || context.state !== 'running') return;
    try {
      const buffer = context.createBuffer(1, result.pcm.length, result.sampleRate);
      buffer.getChannelData(0).set(result.pcm);
      const node = context.createBufferSource();
      node.buffer = buffer;
      node.connect(context.destination);
      node.onended = () => {
        if (source !== node) return;
        source = undefined;
        node.disconnect();
        stop();
        onEnded();
      };
      started = context.currentTime;
      node.start(0, offset);
      source = node;
      cue = 0;
      animate();
    } catch (error) {
      console.warn('Story voice playback failed', error);
      stop();
      onEnded();
    }
  }

  async function play(request: StoryVoiceRequest) {
    stop();
    paused = false;
    const token = generation;
    const voice = await preload(request);
    if (token !== generation) return;
    if (!voice) {
      onEnded();
      return;
    }
    result = voice;
    if (!paused) resume();
  }

  function destroy() {
    stop();
    worker.terminate();
    for (const resolve of queue.splice(0)) resolve(null);
  }

  return { play, preload, pause, resume, stop, destroy };
}
