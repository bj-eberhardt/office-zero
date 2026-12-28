import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { seedProfile } from './home/profileStorage';

const screenshotDirectory = resolve('docs', 'screenshots');

test('captures the README screenshots', { tag: '@sequential' }, async ({ page }) => {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2025-06-15T12:00:00Z') });
  await page.addInitScript(() => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    const seededRandomValues: typeof crypto.getRandomValues = (array) => {
      if (array instanceof Uint32Array && array.length === 1) {
        array[0] = 123456789;
        return array;
      }
      return getRandomValues(array);
    };
    Object.defineProperty(crypto, 'getRandomValues', { value: seededRandomValues });
  });
  await page.goto('/en/');
  await expect(page.getByTestId('welcome-screen')).toBeVisible();
  await expect(page.getByTestId('start-game')).toBeEnabled();
  await expect(page.getByTestId('welcome-demo').getByTestId('office-canvas')).toBeVisible();
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({
    path: resolve(screenshotDirectory, 'welcome-en.png'),
    animations: 'disabled',
    caret: 'hide'
  });

  await seedProfile(page, {
    selectedLevelId: '01-the-intake-switch',
    preferences: {
      language: 'en',
      reducedMotion: true,
      storyVoicesEnabled: false,
      workerHintSeen: true,
      walkthroughPending: false
    },
    programs: [{
      id: 'readme-workflow',
      levelId: '01-the-intake-switch',
      updatedAt: 1,
      instructions: [
        { id: 'readme-input', op: 'input' },
        { id: 'readme-output', op: 'output' }
      ]
    }]
  });
  await page.goto('/en/');
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expect(page.getByTestId('program-row')).toHaveCount(2);
  await expect(page.getByTestId('office-canvas')).toBeVisible();
  await page.getByTestId('current-mission').evaluate((heading: HTMLElement) => heading.blur());
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({
    path: resolve(screenshotDirectory, 'gameplay-en.png'),
    animations: 'disabled',
    caret: 'hide'
  });

  await page.getByTestId('open-campaign-prologue').click();
  const prologue = page.getByTestId('campaign-prologue');
  await expect(prologue.getByTestId('story-line')).toBeVisible();
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({
    path: resolve(screenshotDirectory, 'story-en.png'),
    animations: 'disabled',
    caret: 'hide'
  });
});
