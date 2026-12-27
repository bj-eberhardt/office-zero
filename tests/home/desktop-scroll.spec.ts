import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openWorkspace, seedProgress } from './helpers';

async function loadProgram(page: Page, source: string) {
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill(source);
  await page.getByTestId('officezero-program-apply').click();
  await page.getByTestId('control-report-toggle').click();
}

async function openLongProgram(page: Page) {
  await openWorkspace(page);
  await loadProgram(page, 'INPUT\nOUTPUT\n'.repeat(40));
  await expect(page.getByTestId('program-row')).toHaveCount(80);
  await page.evaluate(() => window.scrollTo(0, 900));
}

// 1536 x 864 is the CSS viewport of a 1920 x 1080 desktop at 125% zoom.
for (const [width, height] of [[1181, 720], [1366, 768], [1440, 900], [1536, 864], [1920, 1080], [1920, 600]]) {
  test(`keeps the office and commands visible at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openLongProgram(page);

    await page.keyboard.press('End');
    await expect(page.getByTestId('program-row').last()).toBeInViewport();

    await expect(page.getByTestId('scene-card')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('command-input')).toBeInViewport({ ratio: 1 });
    await page.getByTestId('command-input').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('program-row')).toHaveCount(81);
  });
}

test('keeps controls available on shallow desktops', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 440 });
  await openLongProgram(page);

  await page.keyboard.press('End');

  await expect(page.getByTestId('step-program')).toBeInViewport({ ratio: 1 });
});

test('follows a distant jump without covering the target with the palette', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  await loadProgram(page, 'JUMP a\n' + 'INPUT\nOUTPUT\n'.repeat(40) + 'a:\nINPUT\nOUTPUT');
  const step = page.getByTestId('step-program');
  await step.click();
  await expect(page.getByTestId('program-row').first()).toHaveAttribute('aria-current', 'step');

  await step.click();

  const target = page.getByTestId('program-row').nth(81);
  await expect(target).toHaveAttribute('aria-current', 'step');
  await expect(target).toBeInViewport({ ratio: 1 });
  const palette = await page.getByTestId('command-palette').boundingBox();
  expect((await target.boundingBox())!.y).toBeGreaterThan(palette!.y + palette!.height);
});

test('running respects manual scrolling while instructions advance', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openLongProgram(page);
  const rows = page.getByTestId('program-row');
  await page.getByTestId('run-program').click();
  await expect(rows.first()).toHaveAttribute('aria-current', 'step');
  await expect(rows.first()).toBeInViewport({ ratio: 1 });

  await page.keyboard.press('End');

  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(rows.last()).toBeInViewport();
  await expect(page.getByTestId('scene-card')).toBeInViewport({ ratio: 1 });
});

test('manual scrolling suspends tracking until the next step', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await openLongProgram(page);
  const step = page.getByTestId('step-program');
  await step.click();
  const active = page.locator('[aria-current="step"][data-testid="program-row"]');
  await expect(active).toBeInViewport({ ratio: 1 });
  await page.mouse.wheel(0, 1200);
  await expect(active).not.toBeInViewport();

  await step.click();

  await expect(page.getByTestId('program-row').nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(active).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('scene-card')).toBeInViewport({ ratio: 1 });
});
