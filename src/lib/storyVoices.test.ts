import { describe, expect, it, vi } from 'vitest';
import { campaignPrologue, storyScenes, type StorySpeaker } from './content/campaign';
import { renderStoryVoice } from './babble';
import { createStoryVoicePlayer } from './storyVoices';
import recipe from './content/voices/babble-recipes.json';

vi.mock('babble-engine', { spy: true });

const lines = [...campaignPrologue.lines, ...Object.values(storyScenes).flat()];

describe('story voices', () => {
  it('passes each translation unchanged with its speaker profile', async () => {
    const engine = await import('babble-engine');
    const render = vi.mocked(engine.render).mockReturnValue({} as ReturnType<typeof engine.render>);
    try {
      for (const language of ['de', 'en'] as const) {
        for (const { id, speaker, text } of lines) {
          renderStoryVoice({ lineId: id, speaker, language, text: text[language] });
          expect(render).toHaveBeenLastCalledWith(text[language], {
            ...recipe.profiles[speaker], sampleRate: recipe.render.sampleRate, seed: recipe.render.seed,
          });
        }
      }
    } finally {
      render.mockRestore();
    }
  });

  it('caches one exact request and reproduces samples after a language change', () => {
    const { id, speaker, text } = lines[0];
    const request = { lineId: id, speaker, text: text.de };
    const first = renderStoryVoice(request);
    expect(first.mouth.at(-1)?.shape).toBe('X');
    expect(first.duration).toBeCloseTo(first.pcm.length / recipe.render.sampleRate);
    expect(renderStoryVoice(request)).toBe(first);
    expect(renderStoryVoice({ ...request, text: text.en })).not.toBe(first);
    expect(renderStoryVoice(request).pcm.every((sample, i) => sample === first.pcm[i])).toBe(true);
  });

  it('reports missing profiles and keeps playback silent on failure', async () => {
    const request = { lineId: 'missing', speaker: 'unknown' as StorySpeaker, text: 'Hallo' };
    expect(() => renderStoryVoice(request)).toThrow('Missing voice profile');
    class FailedWorker {
      onmessage?: (event: { data: null }) => void;
      postMessage() { this.onmessage?.({ data: null }); }
    }
    vi.stubGlobal('Worker', FailedWorker);
    const onMouth = vi.fn();
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const ended = vi.fn();
      await createStoryVoicePlayer({} as AudioContext, onMouth, ended).play(request);
      expect(ended).toHaveBeenCalledOnce();
      expect(onMouth).toHaveBeenLastCalledWith('X');
    } finally {
      warning.mockRestore();
      vi.unstubAllGlobals();
    }
  });
});
