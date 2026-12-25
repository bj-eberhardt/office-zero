import { levels } from './levels';
import transitions from './level-transitions.json';
import prologue from './campaign-prologue.json';
import de from './locales/de.json';
import en from './locales/en.json';
import type { LocalizedText } from '#lib/core/types';

export const speakers = {
  mara: 'Mara Holm',
  toni: 'Toni Becker',
  ruth: 'Ruth Kern',
};

interface Chapter {
  id: keyof typeof en.chapters;
  start: string;
  milestone: string;
  accent: string;
  handoffProp?: 'wind-down-plan';
  milestoneProp?: 'wind-down-contract';
}

export type StorySpeaker = keyof typeof speakers;

interface StoryLineMetadata {
  id: string;
  speaker: StorySpeaker;
  action?: 'greet' | 'point' | 'open-letter' | 'handoff';
}

export interface StoryLine extends StoryLineMetadata {
  text: LocalizedText;
}

const germanLines: Record<string, string> = de.storyLines;
const englishLines: Record<string, string> = en.storyLines;

function localizeLine(line: StoryLineMetadata): StoryLine {
  const german = germanLines[line.id];
  const english = englishLines[line.id];
  if (!german || !english) throw new Error(`Missing translation for story line ${line.id}`);
  return { ...line, text: { de: german, en: english } };
}

export const campaignPrologue = {
  title: { de: de.prologue.title, en: en.prologue.title },
  opening: { de: de.prologue.opening, en: en.prologue.opening },
  lines: (prologue.lines as StoryLineMetadata[]).map(localizeLine),
};
export const storyScenes = Object.fromEntries(Object.entries(transitions as Record<string, StoryLineMetadata[]>)
  .map(([level, lines]) => [level, lines.map(localizeLine)]));
export const campaignFinale = '56-closed-by-head-office';

const chapters: Chapter[] = [
  {
    id: 'receipt', start: '01-the-intake-switch', milestone: '08-the-zero-point', accent: '#e2bb79',
  },
  {
    id: 'costs', start: '09-double-advance', milestone: '19-descending-check-run', accent: '#f0a08d',
  },
  {
    id: 'attachments', start: '20-batch-closeout', milestone: '33-label-digits', accent: '#e5c28a',
  },
  {
    id: 'records', start: '34-channel-codes', milestone: '43-courier-chain', accent: '#9ad9c4',
  },
  {
    id: 'decision', start: '44-factor-register', milestone: '45-sorting-central', accent: '#e0cf9a',
  },
  {
    id: 'wind-down', start: '46-deadline-extension', milestone: '51-the-fine-print', accent: '#d8a681',
    handoffProp: 'wind-down-plan',
    milestoneProp: 'wind-down-contract',
  },
  {
    id: 'content-review', start: '52-full-version-on-request', milestone: campaignFinale, accent: '#a1beb8',
  },
];

export const campaignChapters = chapters.map((chapter, index) => {
  const start = levels.findIndex(({ id }) => id === chapter.start);
  const next = chapters[index + 1];
  const end = next ? levels.findIndex(({ id }) => id === next.start) : levels.length;
  const motif = chapter.id === 'content-review' ? 'records' : chapter.id;
  const german = de.chapters[chapter.id];
  const english = en.chapters[chapter.id];
  return {
    ...chapter,
    motif,
    title: { de: german.title, en: english.title },
    note: { de: german.note, en: english.note },
    milestoneNote: { de: german.milestoneNote, en: english.milestoneNote },
    levels: levels.slice(start, end).map((level, offset) => ({ level, index: start + offset })),
  };
});

export function chapterFor(levelId: string) {
  const chapter = campaignChapters.find(({ levels }) => levels.some(({ level }) => level.id === levelId));
  if (!chapter) throw new Error(`No campaign chapter for ${levelId}`);
  return chapter;
}

export type CampaignChapter = ReturnType<typeof chapterFor>;
