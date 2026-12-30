import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { seedProfile } from './profileStorage';

test.use({ dismissWalkthrough: false, dismissCommandIntro: false });

async function expectTranslucentSpotlight(page: Page) {
  const spotlight = page.getByTestId('walkthrough-spotlight');
  await expect(spotlight).toHaveCSS('box-shadow', /rgba\(\d+, \d+, \d+, 0\.[345]\d*\)/);
}

async function expectHelpBesideLevel(page: Page) {
  const name = page.getByTestId('header-level-name');
  const help = page.getByTestId('walkthrough-help');
  await expect(name).toContainText(await page.getByTestId('current-mission').innerText());
  const [nameBounds, helpBounds] = await Promise.all([name.boundingBox(), help.boundingBox()]);
  if (!nameBounds || !helpBounds) throw new Error('The level name and Help button must be visible');
  expect(helpBounds.x).toBeGreaterThanOrEqual(nameBounds.x + nameBounds.width);
  expect(Math.abs(helpBounds.y + helpBounds.height / 2 - nameBounds.y - nameBounds.height / 2)).toBeLessThan(2);
}

test('guides a new player from the first instruction to a visible package pickup', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const invitation = page.getByTestId('walkthrough-invitation');
  const tour = page.getByTestId('walkthrough');
  const editor = page.getByTestId('program-editor');
  const stage = page.getByTestId('office-stage');
  const worker = stage.getByTestId('office-worker');
  const hint = stage.getByTestId('worker-hint');
  const distanceFromWorker = async () => {
    const [figure, bubble] = await Promise.all([worker.boundingBox(), hint.boundingBox()]);
    if (!figure || !bubble) throw new Error('The worker and appearance hint must be visible');
    return Math.abs(figure.x + figure.width / 2 - bubble.x - bubble.width / 2);
  };

  await expect(invitation).toBeVisible();
  await expect(page.getByTestId('command-intro')).toBeHidden();
  await invitation.getByTestId('walkthrough-start').click();
  await expect(tour).toHaveAttribute('data-step', 'orientation');
  await expectTranslucentSpotlight(page);
  await expect(tour.getByTestId('walkthrough-skip')).toHaveCount(0);
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'belts');
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'goal');
  const expectedValues = JSON.parse((await stage.getAttribute('data-input-packages'))!).join(' · ');
  await expect(tour.getByTestId('walkthrough-description')).toContainText(expectedValues);
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'insert');
  await expect(editor.getByTestId('command-input')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tour).toHaveAttribute('data-step', 'execute');
  await expect(page.getByTestId('step-program')).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(tour).toHaveAttribute('data-step', 'handoff');
  await expect(tour.getByTestId('walkthrough-description')).toHaveAttribute('data-message-id', 'walkthrough.handoff');
  await expect(tour.getByTestId('walkthrough-skip')).toHaveCount(0);
  await expect(stage).toHaveAttribute('data-held-value', /^-?\d+$/);
  await expect(page.getByTestId('failure-dialog')).toBeHidden();
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toBeHidden();
  await expect(editor.getByTestId('program-row')).toHaveCount(1);
  await expect(editor.getByTestId('command-output')).toBeFocused();
  await expect(hint).toBeVisible();
  await expect.poll(distanceFromWorker).toBeLessThan(2);
  await page.getByTestId('reset-program').click();
  await expect(stage).toHaveAttribute('data-held-value', 'null');
  await expect.poll(distanceFromWorker).toBeLessThan(2);
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('failure-dialog')).toBeVisible();
});

test('replays the full walkthrough in the workspace while preserving the saved workflow and playback', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const invitation = page.getByTestId('walkthrough-invitation');
  const tour = page.getByTestId('walkthrough');
  const editor = page.getByTestId('program-editor');
  const rows = editor.getByTestId('program-row');
  const stage = page.getByTestId('office-stage');
  const step = page.getByTestId('step-program');

  await invitation.getByTestId('walkthrough-start').click();
  await tour.getByTestId('walkthrough-next').click();
  await tour.getByTestId('walkthrough-next').click();
  await tour.getByTestId('walkthrough-next').click();
  await editor.getByTestId('command-input').click();
  await expect(tour).toHaveAttribute('data-step', 'execute');
  await editor.getByTestId('command-output').click();
  await editor.getByTestId('command-input').click();
  await expect(rows).toHaveCount(3);
  await page.reload();
  await expect(rows).toHaveCount(3);
  await expect(invitation).toBeHidden();
  await expect(tour).toBeHidden();
  await step.click();
  await expect(stage).toHaveAttribute('data-held-value', /^-?\d+$/);
  const previousPackage = (await stage.getAttribute('data-held-value'))!;
  await step.click();
  await expect(stage).toHaveAttribute('data-output-count', '1');

  const help = page.getByTestId('walkthrough-help');
  const preview = page.getByTestId('walkthrough-preview');
  await help.click();
  await expect(tour).toHaveAttribute('data-step', 'orientation');
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'belts');
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'goal');
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'insert');
  await expect(preview).toBeHidden();
  await expect(page.getByTestId('run-program')).toBeDisabled();
  await expect(rows).toHaveCount(0);
  await expect(stage).toHaveAttribute('data-held-value', 'null');
  await expect(stage).toHaveAttribute('data-output-count', '0');
  await editor.getByTestId('command-input').dragTo(editor.getByTestId('program-list'));
  await expect(tour).toHaveAttribute('data-step', 'execute');
  await step.click();
  await expect(tour).toHaveAttribute('data-step', 'handoff');
  await expect(stage).toHaveAttribute('data-held-value', previousPackage);
  await expect(page.getByTestId('failure-dialog')).toBeHidden();
  await tour.getByTestId('walkthrough-next').click();

  await expect(editor.getByTestId('command-output')).toBeFocused();
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toHaveAttribute('data-op', 'output');
  await expect(stage).toHaveAttribute('data-held-value', 'null');
  await expect(stage).toHaveAttribute('data-output-count', '1');
  await help.click();
  await expect(tour).toHaveAttribute('data-step', 'orientation');
  await tour.getByTestId('walkthrough-next').click();
  await tour.getByTestId('walkthrough-next').click();
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'insert');
  await editor.getByTestId('command-input').click();
  await expect(rows).toHaveCount(1);
  await page.reload();
  await expect(tour).toBeHidden();
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toHaveAttribute('data-op', 'output');
});

test('keeps an unanswered invitation on reload and shows the command introduction when skipped', async ({ page }) => {
  await page.goto('/');
  const invitation = page.getByTestId('walkthrough-invitation');
  const intro = page.getByTestId('command-intro');
  await expect(invitation).toBeVisible();
  await page.reload();
  await expect(invitation).toBeVisible();

  await invitation.getByTestId('walkthrough-skip').click();

  await expect(invitation).toBeHidden();
  await expect(intro).toBeVisible();
  await intro.getByTestId('close-command-intro').click();
  await page.reload();
  await expect(page.getByTestId('program-editor')).toBeVisible();
  await expect(invitation).toBeHidden();

  const tour = page.getByTestId('walkthrough');
  await page.getByTestId('walkthrough-help').click();
  await expect(tour).toHaveAttribute('data-step', 'orientation');
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'belts');
  await tour.getByTestId('walkthrough-next').click();
  await tour.getByTestId('walkthrough-next').click();
  await expect(tour).toHaveAttribute('data-step', 'insert');
  await expect(page.getByTestId('walkthrough-preview')).toBeHidden();
});

for (const assignment of [
  { id: '03-stamp-order', previous: '02-the-recurring-file', command: 'load', sceneMessage: 'walkthrough.memory', saved: true },
  { id: '05-one-chair-two-receipts', previous: '04-the-interim-archive', command: 'input', sceneMessage: 'walkthrough.pneumaticPost', saved: false },
] as const) {
  test(`walks through the current workspace in ${assignment.id}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProfile(page, {
      completed: [assignment.previous],
      selectedLevelId: assignment.id,
      programs: assignment.saved ? [{
        id: 'saved-workflow', levelId: assignment.id, updatedAt: 1,
        instructions: [{ id: 'saved-load', op: 'load', operand: 3 }],
        memoryNames: { 3: 'stamp' },
      }] : [],
    });
    await page.goto('/');
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', assignment.id);
    await expectHelpBesideLevel(page);
    await expect(page.getByTestId('walkthrough-invitation')).toBeHidden();
    const tour = page.getByTestId('walkthrough');
    const editor = page.getByTestId('program-editor');
    const rows = editor.getByTestId('program-row');
    const scene = page.getByTestId('office-stage');

    const errors: Error[] = [];
    page.on('pageerror', (error) => errors.push(error));
    const slot = page.getByTestId('board-memory-3');
    if (assignment.saved) await expect(slot).toHaveAttribute('data-name', 'stamp');
    await page.getByTestId('walkthrough-help').click();
    await expect(tour).toHaveAttribute('data-step', 'orientation');
    await expect(page.getByTestId('walkthrough-preview')).toBeHidden();
    await tour.getByTestId('walkthrough-next').click();
    await expect(tour.getByTestId('walkthrough-description')).toHaveAttribute('data-message-id', assignment.sceneMessage);
    await tour.getByTestId('walkthrough-next').click();
    await expect(tour).toHaveAttribute('data-step', 'goal');
    await tour.getByTestId('walkthrough-next').click();
    await expect(tour).toHaveAttribute('data-step', 'insert');
    await expect(rows).toHaveCount(0);
    if (assignment.saved) await expect(slot).toHaveAttribute('data-name', '');
    const command = editor.getByTestId(`command-${assignment.command}`);
    await expect(command).toBeFocused();
    await command.click();
    await expect(tour).toHaveAttribute('data-step', 'execute');
    await page.getByTestId('step-program').click();
    await expect(tour).toHaveAttribute('data-step', 'handoff');
    await expect(tour.getByTestId('walkthrough-description')).toHaveAttribute('data-message-id', 'walkthrough.handoff');
    await expect(scene).toHaveAttribute('data-held-value', assignment.saved ? /^"S"$/ : /^-?\d+$/);
    await tour.getByTestId('walkthrough-next').click();

    await expect(rows).toHaveCount(assignment.saved ? 1 : 0);
    if (assignment.saved) await expect(rows.first()).toHaveAttribute('data-instruction-id', 'saved-load');
    if (assignment.saved) await expect(slot).toHaveAttribute('data-name', 'stamp');
    expect(errors).toEqual([]);
    await expect(scene).toHaveAttribute('data-held-value', 'null');
  });
}

test.describe('touch walkthrough', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, reducedMotion: 'reduce' });

  test('lets a player explore the screen and then insert and step with touch', async ({ page }) => {
    await page.goto('/');
    const invitation = page.getByTestId('walkthrough-invitation');
    const tour = page.getByTestId('walkthrough');
    const input = page.getByTestId('command-input');
    const step = page.getByTestId('step-program');

    await invitation.getByTestId('walkthrough-start').tap();
    await expectTranslucentSpotlight(page);
    await expectHelpBesideLevel(page);
    await page.getByTestId('toggle-language').tap();
    await expect(page.getByTestId('app')).toHaveAttribute('lang', 'en');
    await expectHelpBesideLevel(page);
    await tour.getByTestId('walkthrough-next').tap();
    await tour.getByTestId('walkthrough-next').tap();
    await tour.getByTestId('walkthrough-next').tap();

    await expect(input).toBeInViewport();
    await input.tap();
    await expect(step).toBeInViewport();
    await step.tap();
    await expect(tour).toHaveAttribute('data-step', 'handoff');
    await expect(page.getByTestId('failure-dialog')).toBeHidden();
  });
});
