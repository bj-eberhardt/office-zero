import type { Language, LevelConfig, LevelDefinition, LevelText } from '#lib/core/types';
import { validateLevel } from './validation';
import { resolveLevel } from './rounds';

const configs = import.meta.glob('./levels/*.json', { eager: true, import: 'default' });

export const levels: LevelConfig[] = Object.values(configs).map((level) => {
  if (!validateLevel(level)) throw new Error(`Invalid level configuration: ${JSON.stringify(level)}`);
  return { ...level, legacy: level.legacy ?? false };
}).sort((first, second) => first.order - second.order);

export function getLevel(id: string, seed = 0): LevelDefinition {
  const level = levels.find((candidate) => candidate.id === id);
  if (!level) throw new Error(`Unknown level: ${id}`);
  return resolveLevel(level, seed);
}

export function isCampaignLevelUnlocked(index: number, completed: readonly string[]): boolean {
  return index === 0 || completed.includes(levels[index - 1]?.id);
}

export function levelText({ translations }: Pick<LevelDefinition, 'translations'>, language: Language): LevelText {
  return { ...translations.de, ...translations[language] };
}
