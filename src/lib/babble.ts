import { render, type RenderResult, type StyleId } from 'babble-engine';
import type { StorySpeaker } from '#lib/content/campaign';
import type { Language } from '#lib/core/types';
import recipe from './content/voices/babble-recipes.json';

export interface StoryVoiceRequest {
  lineId: string;
  speaker: StorySpeaker;
  text: string;
  language?: Language;
}

// One entry bounds PCM memory. The recipe seed stays constant across replays.
let cached: { key: string; result: RenderResult } | undefined;

export function renderStoryVoice({ lineId, speaker, text, language }: StoryVoiceRequest): RenderResult {
  if (!Object.hasOwn(recipe.profiles, speaker)) throw new Error('Missing voice profile: ' + speaker);
  const key = JSON.stringify([lineId, speaker, language, text]);
  if (cached?.key === key) return cached.result;

  const profile = recipe.profiles[speaker];
  const { sampleRate, seed } = recipe.render;
  const result = render(text, { ...profile, style: profile.style as StyleId, sampleRate, seed });
  cached = { key, result };
  return result;
}
