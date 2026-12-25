import { describe, expect, it } from 'vitest';
import { campaignChapters, campaignPrologue, speakers, storyScenes } from './campaign';
import { levels } from './levels';
import editorial from '../../../tests/fixtures/editorial-expectations.json';
import de from './locales/de.json';
import en from './locales/en.json';

describe('Office Zero campaign', () => {
  it('has a bilingual prologue before the first assignment', () => {
    expect(campaignPrologue.lines.length).toBeGreaterThan(0);
    for (const copy of [campaignPrologue.title, campaignPrologue.opening, ...campaignPrologue.lines.map(({ text }) => text)]) {
      expect(copy.de).toMatch(/\S/);
      expect(copy.en).toMatch(/\S/);
      expect(copy.de).not.toContain(editorial.prologueSpoiler);
    }
    for (const line of campaignPrologue.lines) expect(Object.hasOwn(speakers, line.speaker)).toBe(true);
  });

  it('covers the level order with seven contiguous chapters and a milestone per chapter', () => {
    expect(campaignChapters.map(({ levels }) => [levels[0].level.order, levels.at(-1)?.level.order])).toEqual([
      [1, 8], [9, 19], [20, 33], [34, 43], [44, 45], [46, 51], [52, 56],
    ]);
    expect(campaignChapters.flatMap(({ levels }) => levels.map(({ level }) => level.id))).toEqual(levels.map(({ id }) => id));
    for (const chapter of campaignChapters) {
      expect(chapter.milestone).toBe(chapter.levels.at(-1)?.level.id);
      for (const copy of [chapter.title, chapter.note, chapter.milestoneNote]) {
        expect(copy.de).toMatch(/\S/);
        expect(copy.en).toMatch(/\S/);
      }
    }
  });

  it('has a bilingual transition for each level and brings all three colleagues together in the epilogue', () => {
    expect(Object.keys(storyScenes).sort()).toEqual(levels.map(({ id }) => id).sort());
    const lineIds = [...campaignPrologue.lines, ...Object.values(storyScenes).flat()].map(({ id }) => id);
    expect(lineIds.every((id) => typeof id === 'string' && id.length > 0)).toBe(true);
    expect(new Set(lineIds).size).toBe(lineIds.length);
    for (const locale of [de, en]) {
      expect(Object.keys(locale.storyLines).sort()).toEqual([...lineIds].sort());
      expect(Object.keys(locale.chapters).sort()).toEqual(campaignChapters.map(({ id }) => id).sort());
    }
    expect(storyScenes['01-the-intake-switch'].map(({ id }) => id)).toEqual(['01-the-intake-switch.open', '01-the-intake-switch.reveal', '01-the-intake-switch.return']);
    expect(storyScenes['01-the-intake-switch'][1].text.de).toContain(editorial.firstReveal);
    expect(storyScenes['07-four-and-eight'].map(({ id }) => id)).toEqual(['07-four-and-eight.1', '07-four-and-eight.2']);
    expect(storyScenes['08-the-zero-point'][0].text.de).toContain(editorial.advanceHandoff);
    expect(storyScenes['06-triple-pricing'].map(({ id }) => id)).toEqual(['06-triple-pricing.1', '06-triple-pricing.2']);
    expect(storyScenes['13-double-booking'].map(({ id, speaker }) => [id, speaker])).toEqual([
      ['13-double-booking.1', 'ruth'], ['13-double-booking.2', 'mara'],
    ]);
    expect(storyScenes['12-balance-makeover'].map(({ id, speaker }) => [id, speaker])).toEqual([
      ['12-balance-makeover.1', 'toni'], ['12-balance-makeover.2', 'ruth'],
    ]);
    expect(storyScenes['22-batch-minimum'].map(({ speaker, text }) => [speaker, text.de, text.en])).toEqual(editorial.balanceScene);
    expect(storyScenes['19-descending-check-run'].map(({ speaker, text }) => [speaker, text.de])).toEqual(editorial.batchHandoff);
    const batchCloseout = levels.find(({ id }) => id === '20-batch-closeout');
    expect(batchCloseout?.translations.de.description).toContain(editorial.batchTerminator);
    expect(storyScenes['16-discrepancy-log'].map(({ id, speaker }) => [id, speaker])).toEqual([
      ['16-discrepancy-log.1', 'toni'], ['16-discrepancy-log.2', 'ruth'],
    ]);
    expect(storyScenes['17-letter-distance'].map(({ id, speaker }) => [id, speaker])).toEqual([
      ['17-letter-distance.1', 'ruth'],
      ['17-letter-distance.2', 'mara'],
      ['17-letter-distance.3', 'ruth'],
    ]);
    for (const [id, lines] of Object.entries(storyScenes)) {
      expect(lines.length, id).toBeGreaterThanOrEqual(1);
      expect(lines.length, id).toBeLessThanOrEqual(3);
      for (const { speaker, text } of lines) {
        expect(Object.hasOwn(speakers, speaker), id).toBe(true);
        expect(text.de, id).toMatch(/\S/);
        expect(text.en, id).toMatch(/\S/);
      }
    }
    expect(storyScenes['45-sorting-central'].map(({ speaker }) => speaker)).toEqual(['mara', 'toni', 'ruth']);
    expect(storyScenes['49-two-registers'].at(-1)?.action).toBe('handoff');
    expect(storyScenes['51-the-fine-print'].map(({ speaker }) => speaker)).toEqual(['mara', 'toni', 'ruth']);
    expect(storyScenes['56-closed-by-head-office'].map(({ speaker }) => speaker)).toEqual(['mara', 'toni', 'ruth']);
  });
});
