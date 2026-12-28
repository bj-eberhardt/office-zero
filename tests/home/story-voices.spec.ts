import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { readProfiles, seedProfile } from './profileStorage';

async function observeAudio(page: Page, blockAutoplay = false) {
  await page.addInitScript((blocked) => {
    const source = AudioBufferSourceNode.prototype;
    const start = source.start;
    const stop = source.stop;
    source.start = function (...args) {
      start.apply(this, args);
      Object.assign(window, { currentVoice: this });
      document.documentElement.dataset.offset = String(args[1] ?? 0);
      const { dataset } = document.documentElement;
      dataset.voiceStarts = String(Number(dataset.voiceStarts ?? 0) + 1);
    };
    source.stop = function (...args) {
      stop.apply(this, args);
      const { dataset } = document.documentElement;
      dataset.voiceStops = String(Number(dataset.voiceStops ?? 0) + 1);
    };

    if (blocked) {
      const audio = AudioContext.prototype;
      const state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state')?.get;
      const resume = audio.resume;
      const unlocked = new WeakSet<AudioContext>();
      Object.defineProperty(audio, 'state', {
        get() {
          return unlocked.has(this) ? state?.call(this) : 'suspended';
        },
      });
      audio.resume = async function () {
        if (!document.documentElement.dataset.allowVoices) throw new DOMException('Playback requires activation', 'NotAllowedError');
        await resume.call(this);
        unlocked.add(this);
        this.dispatchEvent(new Event('statechange'));
      };
    }
  }, blockAutoplay);
}

function finishCurrentVoice(page: Page) {
  return page.evaluate(() => {
    const audioWindow: Window & { currentVoice?: AudioBufferSourceNode } = window;
    if (!audioWindow.currentVoice) throw new Error('No story voice has started');
    audioWindow.currentVoice.dispatchEvent(new Event('ended'));
  });
}

function audioEvents(page: Page, key: 'voiceStarts' | 'voiceStops') {
  return page.evaluate((name) => Number(document.documentElement.dataset[name] ?? 0), key);
}

test.describe('story voices', () => {
  test.use({ dismissPrologue: false, dismissStory: false });

  test('stops on pause and dismissal and remembers the voice setting', async ({ page }) => {
    await observeAudio(page);
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(60_000);
    await page.goto('/');

    const prologue = page.getByTestId('campaign-prologue');
    const pause = prologue.getByTestId('story-pause');
    const toggle = prologue.getByTestId('story-voice-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(await audioEvents(page, 'voiceStarts')).toBe(0);

    await page.clock.fastForward(2_100);
    await expect.poll(() => audioEvents(page, 'voiceStarts'), { timeout: 15_000 }).toBe(1);
    await expect.poll(async () => {
      await page.clock.runFor(60);
      return prologue.locator('[data-mouth]:not([data-mouth="X"])').count();
    }).toBe(1);
    await pause.click();
    await expect(prologue.locator('[data-mouth]:not([data-mouth="X"])')).toHaveCount(0);
    await expect(pause).toHaveCSS('outline-style', 'solid');
    await expect(pause).toHaveCSS('outline-offset', /^-/);
    expect(await audioEvents(page, 'voiceStops')).toBe(1);
    await pause.click();
    expect(await audioEvents(page, 'voiceStarts')).toBe(2);
    expect(await page.evaluate(() => Number(document.documentElement.dataset.offset))).toBeGreaterThan(0);
    await finishCurrentVoice(page);

    await page.clock.fastForward(12_000);
    await expect.poll(() => audioEvents(page, 'voiceStarts'), { timeout: 15_000 }).toBe(3);
    await prologue.getByTestId('prologue-action').click();
    await expect(prologue).toBeHidden();
    expect(await audioEvents(page, 'voiceStops')).toBe(2);

    await page.getByTestId('open-campaign-prologue').click();
    await toggle.click();
    await expect(toggle).toHaveCSS('outline-style', 'solid');
    await toggle.press('Tab');
    await expect(pause).toBeFocused();
    await expect(pause).toHaveCSS('outline-style', 'solid');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await readProfiles(page))[0].preferences.storyVoicesEnabled).toBe(false);
    await prologue.getByTestId('prologue-action').click();
    await page.reload();
    await page.getByTestId('open-campaign-prologue').click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await page.clock.fastForward(2_100);
    await expect(prologue.getByTestId('story-line')).toBeVisible();
    expect(await audioEvents(page, 'voiceStarts')).toBe(0);
  });

  test('keeps dialogue readable through autoplay blocking and stops speaking in a hidden tab', async ({ page }) => {
    await observeAudio(page, true);
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(60_000);
    await seedProfile(page, { preferences: { storyVoicesEnabled: undefined } });
    await page.goto('/');

    const prologue = page.getByTestId('campaign-prologue');
    const toggle = prologue.getByTestId('story-voice-toggle');
    await expect(toggle).toBeVisible();
    await page.clock.fastForward(2_100);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.welcome');
    expect(await audioEvents(page, 'voiceStarts')).toBe(0);

    await page.evaluate(() => { document.documentElement.dataset.allowVoices = 'true'; });
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => audioEvents(page, 'voiceStarts'), { timeout: 15_000 }).toBe(1);

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await audioEvents(page, 'voiceStops')).toBe(1);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(await audioEvents(page, 'voiceStarts')).toBe(2);
    await finishCurrentVoice(page);
    await page.clock.fastForward(12_000);
    await expect.poll(() => audioEvents(page, 'voiceStarts'), { timeout: 15_000 }).toBe(3);
  });

  test('keeps Continue available while speaking and silences the animated outro', async ({ page }) => {
    await observeAudio(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProfile(page, {
      completed: ['01-the-intake-switch', '02-the-recurring-file', '56-closed-by-head-office'],
      selectedLevelId: '02-the-recurring-file',
    });
    await page.goto('/');
    await page.getByTestId('level-03-stamp-order').click();

    const story = page.getByTestId('story-dialog');
    const proceed = story.getByTestId('story-continue');
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '02-the-recurring-file.1');
    await expect.poll(() => audioEvents(page, 'voiceStarts'), { timeout: 15_000 }).toBe(1);
    await expect(story.locator('[data-mouth]:not([data-mouth="X"])')).toHaveCount(0);
    await expect(proceed).toBeEnabled();
    await proceed.click();
    await expect(story).toBeHidden();
    expect(await audioEvents(page, 'voiceStops')).toBe(1);

    await page.getByTestId('story-replay-56-closed-by-head-office').click();
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '56-closed-by-head-office.1');
    await expect.poll(() => audioEvents(page, 'voiceStarts'), { timeout: 15_000 }).toBe(2);
    await proceed.click();
    await expect(story.getByTestId('campaign-outro')).toBeVisible();
    expect(await audioEvents(page, 'voiceStops')).toBe(2);
    await expect(story.getByTestId('story-voice-toggle')).toHaveCount(0);
  });
});
