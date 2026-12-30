import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { seedProfile } from './home/profileStorage';

const screenshotDirectory = resolve('docs', 'screenshots');

async function captureScreenshot(page: Page, testInfo: TestInfo, filename: string) {
  const path = resolve(screenshotDirectory, filename);
  await page.screenshot({ path, animations: 'disabled', caret: 'hide' });
  // Preserve the original filename in the CI test-results artifact.
  await copyFile(path, testInfo.outputPath(filename));
  await testInfo.attach(filename, { path, contentType: 'image/png' });
}

for (const language of ['de', 'en'] as const) {
  test(`captures the README screenshots (${language})`, { tag: '@sequential' }, async ({ page }, testInfo) => {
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
    await page.goto(language === 'de' ? '/' : '/en/');
    await expect(page.getByTestId('app')).toHaveAttribute('lang', language);
    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    await expect(page.getByTestId('start-game')).toBeEnabled();
    await expect(page.getByTestId('welcome-demo').getByTestId('office-canvas')).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });
    await captureScreenshot(page, testInfo, `welcome-${language}.png`);

    await seedProfile(page, {
      selectedLevelId: '01-the-intake-switch',
      preferences: {
        language,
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
    await page.goto(language === 'de' ? '/' : '/en/');
    await expect(page.getByTestId('app')).toHaveAttribute('lang', language);
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
    await expect(page.getByTestId('program-row')).toHaveCount(2);
    await expect(page.getByTestId('office-canvas')).toBeVisible();
    await page.getByTestId('current-mission').evaluate((heading: HTMLElement) => heading.blur());
    await page.evaluate(async () => { await document.fonts.ready; });
    await captureScreenshot(page, testInfo, `gameplay-${language}.png`);

    await page.getByTestId('open-campaign-prologue').click();
    const prologue = page.getByTestId('campaign-prologue');
    await expect(prologue.getByTestId('story-line')).toBeVisible();
    await page.evaluate(async () => { await document.fonts.ready; });
    await captureScreenshot(page, testInfo, `story-${language}.png`);
  });
}
