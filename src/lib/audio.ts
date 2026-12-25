let context: AudioContext | null = null;

export function getAudioContext() {
  if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  return context;
}

export function unlockAudio() {
  const audio = getAudioContext();
  if (audio && audio.state !== 'running' && audio.state !== 'closed') {
    void audio.resume().catch(() => undefined);
  }
}

export function playTone(kind: 'run' | 'step' | 'success' | 'failure') {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') void context.resume();

  const frequencies = { run: 220, step: 330, success: 660, failure: 120 };
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = kind === 'failure' ? 'sawtooth' : 'sine';
  oscillator.frequency.value = frequencies[kind];
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(kind === 'failure' ? 0.035 : 0.06, context.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (kind === 'success' ? 0.22 : 0.1));
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + (kind === 'success' ? 0.24 : 0.12));
}
