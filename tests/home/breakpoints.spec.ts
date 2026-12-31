import { expect, test } from './fixtures';
import { applyReference, openWorkspace } from './helpers';
import { seedProfile } from './profileStorage';

test('stops before the first and adjacent commands and steps through a breakpoint', async ({ page }) => {
  // Given
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const points = page.getByTestId('breakpoint');
  const run = page.getByTestId('run-program');
  const count = page.getByTestId('playback-step-count');
  await points.first().press('Enter');
  await points.nth(1).click();

  // When
  await run.click();

  // Then
  await expect(points.first()).toHaveAttribute('data-halted', 'true');
  await expect(count).toHaveAttribute('data-steps', '0');
  await run.click();
  await expect(points.nth(1)).toHaveAttribute('data-halted', 'true');
  await expect(count).toHaveAttribute('data-steps', '1');
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-output-count', '0');
  await points.nth(1).click();
  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(points.nth(1)).toHaveAttribute('data-halted', 'false');
  await page.getByTestId('step-program').click();
  await expect(count).toHaveAttribute('data-steps', '2');
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-output-count', '1');
  await page.getByTestId('reset-program').click();
  await expect(points.first()).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(points.first()).toHaveAttribute('aria-pressed', 'false');
});

test('resumes at the current position and checks marks again after seeking', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const points = page.getByTestId('breakpoint');
  const run = page.getByTestId('run-program');
  const timeline = page.getByTestId('playback-timeline');
  await points.first().click();
  await points.nth(1).click();
  await page.getByTestId('step-program').click();
  await expect(timeline).toHaveValue('1');

  await run.click();

  await expect(points.nth(1)).toHaveAttribute('data-halted', 'true');
  await timeline.press('Home');
  await expect(timeline).toHaveValue('0');
  await expect(points.first()).toHaveAttribute('data-halted', 'false');
  await run.click();
  await expect(points.first()).toHaveAttribute('data-halted', 'true');
  await page.getByTestId('step-program').click();
  await expect(timeline).toHaveValue('1');
  await expect(points.nth(1)).toHaveAttribute('data-halted', 'false');
});

test('keeps marks across level changes and starts record copies without marks', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  await page.getByTestId('run-program').click();
  await page.getByTestId('close-success-dialog').click();
  const first = page.getByTestId('breakpoint').first();
  await first.click();
  await page.getByTestId('level-02-the-recurring-file').click();
  await page.getByTestId('level-01-the-intake-switch').click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('load-best-size').click();

  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('program-undo').click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
});

test('restores session marks when switching back to the same profile', async ({ page }) => {
  const levelId = '01-the-intake-switch';
  await seedProfile(page, { name: 'Alex', additionalNames: ['Bea'], selectedLevelId: levelId });
  await page.goto('/');
  await page.getByTestId('command-input').click();
  const first = page.getByTestId('breakpoint').first();
  await first.click();
  const profiles = page.getByTestId('open-profiles');
  const select = page.getByTestId('select-profile');

  await profiles.click();
  await select.and(page.locator('[data-profile-name="Bea"]')).click();

  await expect(page.getByTestId('program-row')).toHaveCount(0);
  await page.getByTestId('command-input').click();
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await profiles.click();
  await select.and(page.locator('[data-profile-name="Alex"]')).click();
  await expect(first).toHaveAttribute('aria-pressed', 'true');
});

test('scrolls only the floating editor to a mark added during playback', { tag: '@sequential' }, async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await openWorkspace(page);
  await page.getByTestId('control-report-toggle').click();
  const source = page.getByTestId('officezero-program-source');
  await source.fill(['INPUT', ...Array(25).fill('COMMENT Block'), 'OUTPUT'].join('\n'));
  await page.getByTestId('officezero-program-apply').click();
  const panel = page.getByTestId('workflow-panel');
  const point = panel.getByTestId('breakpoint').last();
  await page.getByTestId('playback-speed-toggle').click();
  await page.getByTestId('playback-speed-0.5').click();
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('program-row').first()).toHaveAttribute('aria-current', 'step');
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('stage-status')).toHaveAttribute('data-status', 'paused');

  await point.click();
  await panel.evaluate((element) => { element.scrollTop = 0; });
  await page.getByTestId('run-program').click();
  const scroll = await page.evaluate(() => window.scrollY);

  await expect(point).toHaveAttribute('data-halted', 'true');
  await expect(point).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(scroll);
});

test.describe('touch breakpoints', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 840 } });

  test('keeps marks on moved commands and restores them on undo after deletion or replacement', async ({ page }) => {
    await openWorkspace(page);
    await page.getByTestId('command-input').click();
    await page.getByTestId('command-output').click();
    const points = page.getByTestId('breakpoint');
    await points.first().tap();

    await page.getByTestId('instruction-handle').first().press('ArrowDown');

    await expect(points.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('program-row').nth(1).getByTestId('remove-instruction').click();
    await expect(points).toHaveCount(1);
    await page.getByTestId('program-undo').click();
    await expect(points.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await applyReference(page, '01-the-intake-switch');
    await expect(page.locator('[data-testid="breakpoint"][aria-pressed="true"]')).toHaveCount(0);
    await page.getByTestId('program-undo').click();
    await expect(points.nth(1)).toHaveAttribute('aria-pressed', 'true');
  });
});

test('resumes a self jump once per visit after the step limit warning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.getByTestId('level-02-the-recurring-file').click();
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('again:\nJUMP again');
  await page.getByTestId('officezero-program-apply').click();
  const point = page.getByTestId('breakpoint');
  const run = page.getByTestId('run-program');
  await point.click();

  await run.click();

  await expect(page.getByTestId('playback-step-limit')).toBeVisible();
  await expect(point).toHaveAttribute('data-halted', 'false');
  for (const steps of [0, 1, 2]) {
    await run.click();
    await expect(point).toHaveAttribute('data-halted', 'true');
    await expect(page.getByTestId('playback-step-count')).toHaveAttribute('data-steps', String(steps));
  }
});
