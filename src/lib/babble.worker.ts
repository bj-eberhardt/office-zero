import { renderStoryVoice, type StoryVoiceRequest } from './babble';

self.onmessage = ({ data }: MessageEvent<StoryVoiceRequest>) => {
  try {
    const { pcm, sampleRate, duration, mouth } = renderStoryVoice(data);
    self.postMessage({ pcm, sampleRate, duration, mouth });
  } catch (error) {
    console.warn('Story voice rendering failed', error);
    self.postMessage(null);
  }
};
