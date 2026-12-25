import { expect, test } from './fixtures';
import { expectOrder, openWorkspace } from './helpers';
import { readProfiles, seedProfile } from './profileStorage';

test('puts the objective directly below the level description on desktop and mobile', async ({ page }) => {
  const firstLevel = '01-the-intake-switch';
  await seedProfile(page, { selectedLevelId: firstLevel });
  await page.goto('/');

  const description = page.getByTestId('level-description');
  const objective = page.getByTestId('level-objective');
  const progress = page.getByTestId('mission-progress');
  await expect(progress).toBeVisible();
  await expect(description).toBeVisible();
  await expect(objective).toBeVisible();

  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 840 });
    const text = (await description.boundingBox())!;
    const goal = (await objective.boundingBox())!;
    const status = (await progress.boundingBox())!;
    expect(goal.y).toBeGreaterThan(text.y + text.height);
    expect(goal.x).toBe(text.x);
    if (width > 760) expect(status.x).toBeGreaterThan(goal.x + goal.width);
    else expect(status.y).toBeGreaterThan(goal.y + goal.height);
  }
});

test('loads and replaces solutions in debug without saving to the regular campaign', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await page.getByTestId('command-input').click();
  await page.reload();
  await expectOrder(page.getByTestId('program-row'), 'input');

  await page.goto('/?debug=1');
  const toggle = page.getByTestId('debug-mode');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expectOrder(page.getByTestId('program-row'), 'input', 'output', 'input', 'output', 'input', 'output');
  const levelNodes = page.getByTestId(/^level-\d{2}-/);
  await expect(levelNodes).toHaveCount(56);
  await expect.poll(() => levelNodes.evaluateAll((nodes) =>
    nodes.every((node) => node instanceof HTMLButtonElement && !node.disabled),
  )).toBe(true);

  const mission = page.getByTestId('current-mission');
  await page.getByTestId('level-08-the-zero-point').click();
  await expectOrder(page.getByTestId('program-row'), 'input', 'jumpZero', 'output', 'jump');
  await toggle.click();
  await expect(page.getByTestId('debug-level-source')).toHaveAttribute('data-source-level', '7');

  const auto = page.getByTestId('debug-auto-solution');
  await auto.click();
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId('level-36-stamp-ring').click();
  await expect(page.getByTestId('program-row')).toHaveCount(0);
  await page.getByTestId('debug-apply-solution').click();
  await expect(page.getByTestId('program-row').first()).toHaveAttribute('data-op', 'input');
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('success-dialog')).toBeVisible();
  expect((await readProfiles(page))[0].progress).toEqual({});
  await page.getByTestId('close-success-dialog').click();

  const unlock = page.getByTestId('debug-unlock-all');
  await unlock.click();
  await expect(mission).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expect(page.getByTestId('level-36-stamp-ring')).toBeDisabled();
  await unlock.click();
  await expect(page.getByTestId('level-36-stamp-ring')).toBeEnabled();
  await page.getByTestId('exit-debug').click();
  await expect(page.getByTestId('debug-mode')).toBeHidden();
  await expect(mission).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expectOrder(page.getByTestId('program-row'), 'input');
  await expect(page.getByTestId('level-09-double-advance')).toBeDisabled();
});

test('tracks and resets speed and command records in an isolated debug profile', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProfile(page, { selectedLevelId: '01-the-intake-switch', name: 'Regular profile' });
  await page.goto('/?debug=1');
  const entry = page.getByTestId('level-02-the-recurring-file');
  await entry.click();
  await expect(page.getByTestId('program-row')).toHaveCount(3);
  const progress = page.getByTestId('mission-progress');
  await expect(progress).toHaveAttribute('data-completed', 'false');
  const result = page.getByTestId('success-dialog');
  await page.getByTestId('run-program').click();
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-count', '23');
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-passed', 'false');
  await result.getByTestId('close-success-dialog').click();
  await expect(progress.getByTestId('best-speed')).toHaveAttribute('data-steps', '23');
  const firstCompletion = await progress.getAttribute('data-completed-at');
  expect(firstCompletion).not.toBeNull();

  await page.getByTestId('debug-mode').click();
  await page.getByTestId('debug-apply-speed-solution').click();
  await expect(page.getByTestId('program-row')).toHaveCount(11);
  await page.getByTestId('run-program').click();

  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-count', '16');
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-target', '16');
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-passed', 'true');
  await result.getByTestId('close-success-dialog').click();
  await expect(progress.getByTestId('best-speed')).toHaveAttribute('data-steps', '16');
  await expect(progress.getByTestId('best-size')).toHaveText('3/3');
  await expect(entry.getByTestId('level-star-speed')).toBeVisible();
  await expect(entry.getByTestId('level-star-size')).toBeVisible();

  await page.reload();
  await expect(progress.getByTestId('best-speed')).toHaveAttribute('data-steps', '16');
  await expect(progress).toHaveAttribute('data-completed-at', firstCompletion!);
  await expect(entry.getByTestId('level-star-speed')).toBeVisible();
  expect((await readProfiles(page))[0].progress).toEqual({});

  const speedToggle = page.getByTestId('playback-speed-toggle');
  await speedToggle.click();
  await page.getByTestId('playback-speed-5').click();
  await expect(speedToggle).toHaveAttribute('data-rate', '5');
  await page.getByTestId('debug-mode').click();
  const reset = page.getByTestId('debug-reset-profile');
  await expect(reset).toBeVisible();
  const reloaded = page.waitForEvent('load');
  await reset.click();
  await reloaded;
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expect(speedToggle).toHaveAttribute('data-rate', '1');
  await entry.click();
  await expect(progress).toHaveAttribute('data-completed', 'false');
  await expect(entry.getByTestId('level-star-speed')).toHaveCount(0);

  await page.goto('/');
  await expect(entry).toBeDisabled();
  await expect(entry.getByTestId('level-star-speed')).toHaveCount(0);
  expect((await readProfiles(page))[0]).toMatchObject({ name: 'Regular profile', progress: {} });
});

test('does not restore a saved level that is still locked', async ({ page }) => {
  await seedProfile(page, { selectedLevelId: '04-the-interim-archive' });
  await page.goto('/');
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expect(page.getByTestId('level-04-the-interim-archive')).toBeDisabled();
});
