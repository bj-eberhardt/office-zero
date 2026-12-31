import type { Page } from '@playwright/test';
import translationExpectations from '../fixtures/translation-expectations.json' with { type: 'json' };
import { expect, test } from './fixtures';
import { applyReference, expectOrder, seedProgress } from './helpers';
import { seedProfile } from './profileStorage';

test.describe('new command introductions', () => {
  test.use({ dismissCommandIntro: false });

  test('keeps command intros closed when revisiting a completed assignment in normal play', async ({ page }) => {
    await seedProfile(page, { completed: ['01-the-intake-switch', '02-the-recurring-file'], selectedLevelId: '03-stamp-order' });
    await page.goto('/');
    await expect(page.getByTestId('level-03-stamp-order')).toBeEnabled();
    await page.getByTestId('level-02-the-recurring-file').click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
    await expect(page.getByTestId('command-intro')).toBeHidden();
    await page.getByTestId('open-command-guide').click();
    await expect(page.getByTestId('command-guide')).toBeVisible();
  });

  test('introduces both starting commands and only JUMP in the next level', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const intro = page.getByTestId('command-intro');
    const entries = intro.getByTestId('command-guide-entry');
    await expect(intro).toBeVisible();
    await expectOrder(entries, 'input', 'output');
    await expect(entries.first().getByTestId('command-guide-description')).toHaveAttribute('data-message-id', 'inputDescription');
    await expect(entries.last().getByTestId('command-guide-description')).toHaveAttribute('data-message-id', 'outputDescription');
    const dismiss = intro.getByTestId('close-command-intro');
    await expect(dismiss).toBeFocused();
    await dismiss.click();
    await expect(intro).toBeHidden();

    for (let index = 0; index < 3; index++) {
      await page.getByTestId('command-input').click();
      await page.getByTestId('command-output').click();
    }
    await page.getByTestId('run-program').click();
    await page.getByTestId('success-dialog').getByTestId('next-level').click();
    await expect(intro).toBeVisible();
    await expectOrder(entries, 'jump');
    await page.keyboard.press('Escape');
    await expect(intro).toBeHidden();

    await page.getByTestId('new-packages').click();
    await expect(intro).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
    await expect(intro).toBeHidden();
  });

  test('introduces commands when choosing a level and keeps the full guide available', async ({ page }) => {
    await page.goto('/?debug=1');
    const intro = page.getByTestId('command-intro');
    await intro.getByTestId('close-command-intro').click();
    await page.getByTestId('toggle-language').click();
    await page.getByTestId('level-10-two-rates').click();
    await expect(intro).toBeHidden();

    const lesson = page.getByTestId('level-09-double-advance');
    await lesson.click();
    await expect(intro).toHaveAttribute('lang', 'en');
    await expectOrder(intro.getByTestId('command-guide-entry'), 'sub');
    await intro.getByTestId('close-command-intro').click();
    await page.getByTestId('open-command-guide').click();
    const guide = page.getByTestId('command-guide');
    await expect(guide.getByTestId('command-guide-entry')).toHaveCount(7);
    await guide.getByTestId('close-command-guide').click();
    await page.getByTestId('level-10-two-rates').click();
    await lesson.click();
    await expect(intro).toBeVisible();
  });

  test('introduces indirect addressing with a concrete lookup in the first indirect level', async ({ page }) => {
    await page.goto('/?debug=1');
    const intro = page.getByTestId('command-intro');
    await intro.getByTestId('close-command-intro').click();

    await page.getByTestId('level-34-channel-codes').click();

    await expect(intro).toBeVisible();
    const hint = intro.getByTestId('level-intro-hint');
    await expect(hint).toContainText('LOAD 4');
    await expect(hint).toContainText('LOAD [4]');
    await expect(hint).toContainText('R');
    await expect(intro.getByTestId('additional-hint')).toHaveCount(0);
    await intro.getByTestId('close-command-intro').click();
    await expect(intro).toBeHidden();
  });

  test('shows the localized hint when the first letter level starts', async ({ page }) => {
    await seedProfile(page, { completed: ['01-the-intake-switch', '02-the-recurring-file'], selectedLevelId: '02-the-recurring-file' });
    await page.goto('/');
    await page.getByTestId('level-03-stamp-order').click();

    const intro = page.getByTestId('command-intro');
    await expect(intro).toBeVisible();
    await expect(intro.getByTestId('level-intro-hint')).toContainText('LOAD');
    await expect(intro.getByTestId('level-intro-hint')).toContainText(translationExpectations.de.letterHintFragment);
    await expect(intro.getByTestId('additional-hint')).toHaveCount(0);
  });

  test('opens optional letter arithmetic hints from the assignment description', async ({ page }) => {
    await page.goto('/?debug=1');

    const intro = page.getByTestId('command-intro');
    await intro.getByTestId('close-command-intro').click();
    await page.getByTestId('toggle-language').click();
    await page.getByTestId('level-17-letter-distance').click();
    await expect(intro).toBeHidden();

    const trigger = page.getByTestId('assignment-hints-trigger');
    await expect(trigger).toBeVisible();
    await trigger.click();
    const dialog = page.getByTestId('assignment-hints-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('lang', 'en');
    await expect(dialog.getByTestId('hints-dialog-intro')).toBeVisible();

    const hints = dialog.getByTestId('additional-hint');
    await expect(hints).toHaveCount(3);
    await expect(hints.first().getByTestId('additional-hint-content')).toBeHidden();
    await hints.first().getByTestId('additional-hint-toggle').click();
    await expect(hints.first().getByTestId('additional-hint-content')).toContainText('SUB');
    await expect(hints.first().getByTestId('additional-hint-content')).toContainText('letters');
    await dialog.getByTestId('close-assignment-hints').click();
    await expect(dialog).toBeHidden();
  });
});

test.describe('campaign command milestones', () => {
  test.use({ dismissCommandIntro: false });

  async function checkAndCloseIntro(page: Page, op: string) {
    const intro = page.getByTestId('command-intro');
    await expect(intro).toBeVisible();
    await expectOrder(intro.getByTestId('command-guide-entry'), op);
    await intro.getByTestId('close-command-intro').click();
  }

  test('introduces LOAD on the empty-belt stamp order and unlocks STORE afterward', { tag: '@sequential' }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '01-the-intake-switch', '02-the-recurring-file');
    await page.goto('/');
    await expect(page.getByTestId('level-04-the-interim-archive')).toBeDisabled();
    await page.getByTestId('level-03-stamp-order').click();
    await checkAndCloseIntro(page, 'load');
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-input-packages', '[]');
    await expect(page.getByTestId('command-input')).toHaveCount(0);
    await applyReference(page, '03-stamp-order');
    const steps = await page.getByTestId('program-row').count();
    for (let index = 0; index < steps; index++) await page.getByTestId('step-program').click();
    const success = page.getByTestId('success-dialog');
    await expect(success).toBeVisible();
    for (const goal of ['size', 'speed']) {
      const challenge = success.getByTestId(`challenge-${goal}`);
      await expect(challenge).toHaveAttribute('data-count', '8');
      await expect(challenge).toHaveAttribute('data-target', '8');
      await expect(challenge).toHaveAttribute('data-passed', 'true');
    }
    await success.getByTestId('next-level').click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '04-the-interim-archive');
    await checkAndCloseIntro(page, 'store');
    await page.reload();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '04-the-interim-archive');
    await expect(page.getByTestId('command-intro')).toBeHidden();
  });

  test('unlocks the subtraction lesson after the zero filter and recalculates the output for new packages', { tag: '@sequential' }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '01-the-intake-switch', '07-four-and-eight');
    await page.goto('/');
    const levelSix = page.getByTestId('level-09-double-advance');
    await expect(levelSix).toBeDisabled();
    await page.getByTestId('level-08-the-zero-point').click();
    await checkAndCloseIntro(page, 'jumpZero');
    await page.getByTestId('control-report-toggle').click();
    await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nJUMP ZERO a\nOUTPUT\nJUMP a');
    await page.getByTestId('officezero-program-apply').click();
    await page.getByTestId('run-program').click();
    await page.getByTestId('success-dialog').getByTestId('next-level').click();

    const mission = page.getByTestId('current-mission');
    await expect(mission).toHaveAttribute('data-level-id', '09-double-advance');
    await checkAndCloseIntro(page, 'sub');
    await page.reload();
    await expect(mission).toHaveAttribute('data-level-id', '09-double-advance');
    await expect(page.getByTestId('command-intro')).toBeHidden();
    await expect(levelSix).toBeEnabled();
    await expect(page.getByTestId('level-11-adjustment-entries')).toBeDisabled();
    await expect(page.getByTestId('command-sub')).toBeVisible();
    await page.getByTestId('control-report-toggle').click();
    const input = page.getByTestId('report-input-values');
    const first = await input.getAttribute('data-values');
    await page.getByTestId('new-packages').click();
    await expect(input).not.toHaveAttribute('data-values', first!);
    const packages = await input.getAttribute('data-values');
    const values: number[] = JSON.parse(packages ?? '[]');
    expect(values).toHaveLength(4);
    await expect(page.getByTestId('report-expected-values')).toHaveAttribute('data-values',
      JSON.stringify([2 * values[0] - values[1], 2 * values[2] - values[3]]));
  });

  test('transports letter packages and unlocks the counting lesson', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '01-the-intake-switch', '16-discrepancy-log');
    await page.goto('/');
    await expect(page.getByTestId('level-18-correcting-the-scan-order')).toBeDisabled();
    await page.getByTestId('level-17-letter-distance').click();
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-input-packages', /^\["[A-Z]"(?:,"[A-Z]"){3}\]$/);
    await page.getByTestId('control-report-toggle').click();
    await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nSTORE 0\nINPUT\nSUB 0\nOUTPUT\nLOAD 0\nOUTPUT\nJUMP a');
    await page.getByTestId('officezero-program-apply').click();
    await page.getByTestId('run-program').click();
    await page.getByTestId('success-dialog').getByTestId('next-level').click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '18-correcting-the-scan-order');
    await checkAndCloseIntro(page, 'bumpUp');
  });
});

test('keeps the command guide at the top right when level five commands wrap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await seedProgress(page, '07-four-and-eight');
  await page.goto('/');
  await page.getByTestId('level-08-the-zero-point').click();

  const first = (await page.getByTestId('command-input').boundingBox())!;
  const last = (await page.getByTestId('command-jumpZero').boundingBox())!;
  const guide = (await page.getByTestId('open-command-guide').boundingBox())!;
  expect(last.y).toBeGreaterThan(first.y);
  expect(guide.y).toBeCloseTo(first.y, 0);
  expect(guide.x).toBeGreaterThan(last.x + last.width);
  expect(guide.x + guide.width).toBeLessThan(320);
});

test('shows the full level five command guide on a desktop viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await seedProgress(page, '07-four-and-eight');
  await page.goto('/');
  await page.getByTestId('level-08-the-zero-point').click();
  await page.getByTestId('open-command-guide').click();

  const guide = page.getByTestId('command-guide');
  await expect(guide.getByTestId('command-guide-entry')).toHaveCount(7);
  await expect(guide.getByTestId('breakpoint-help')).toBeInViewport({ ratio: 1 });
  expect((await guide.boundingBox())!.width).toBeGreaterThan(700);
  const entries = guide.getByTestId('command-guide-entries');
  expect(await entries.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
});

test('keeps the command guide close button inside the frame while scrolling on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 520 });
  await seedProgress(page, '07-four-and-eight');
  await page.goto('/');
  await page.getByTestId('level-08-the-zero-point').click();
  await page.getByTestId('open-command-guide').click();

  const guide = page.getByTestId('command-guide');
  const close = guide.getByTestId('close-command-guide');
  await expect(guide).toBeVisible();
  const initialButton = (await close.boundingBox())!;
  const dialog = (await guide.boundingBox())!;
  expect(initialButton.y + initialButton.height).toBeLessThan(dialog.y + dialog.height - 10);
  expect(await guide.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);

  const entries = guide.getByTestId('command-guide-entries');
  await entries.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  expect(await entries.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect((await close.boundingBox())!.y).toBeCloseTo(initialButton.y, 0);
  await close.click();
  await expect(guide).toBeHidden();
});

test('explains only the current level commands in alphabetical order', async ({ page }) => {
  await seedProgress(page, '01-the-intake-switch', '03-stamp-order');
  await page.goto('/');
  await page.getByTestId('level-04-the-interim-archive').click();
  const guide = page.getByTestId('command-guide');
  await expect(guide).toBeHidden();
  const openGuide = page.getByTestId('open-command-guide');
  await expect(openGuide.getByTestId('command-guide-icon')).toBeVisible();
  await expect(openGuide.getByTestId('command-guide-icon')).toHaveAttribute('aria-hidden', 'true');
  await openGuide.click();
  await expect(guide).toBeVisible();
  await expectOrder(guide.getByTestId('command-guide-entry'), 'input', 'jump', 'load', 'output', 'store');
  await expect(guide.getByTestId('command-guide-description').last()).toHaveAttribute('data-message-id', 'storeDescription');
  await expect(guide.getByTestId('command-guide-description').last()).not.toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(guide).toBeHidden();
  await expect(page.getByTestId('open-command-guide')).toBeFocused();
  await page.getByTestId('level-02-the-recurring-file').click();
  await page.getByTestId('open-command-guide').click();
  await expectOrder(guide.getByTestId('command-guide-entry'), 'input', 'jump', 'output');
  await page.getByTestId('close-command-guide').click();
  await expect(guide).toBeHidden();
});
