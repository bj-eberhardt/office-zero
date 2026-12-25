export const PLAYBACK_SPEEDS = [0.5, 1, 2, 5, 20] as const;
export type PlaybackSpeed = typeof PLAYBACK_SPEEDS[number];

export function readPlaybackSpeed(value: string | null): PlaybackSpeed {
  return PLAYBACK_SPEEDS.find((speed) => String(speed) === value) ?? 1;
}
