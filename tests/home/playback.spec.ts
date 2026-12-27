import { expect, test } from './fixtures';
import { applyReference, openWorkspace, seedProgress } from './helpers';
import { overwritePreference, seedProfile } from './profileStorage';

test('keeps the stage, playback controls and file note in the same card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();
  await page.getByTestId('step-program').click();

  const card = page.getByTestId('scene-card');
  await expect(page.getByTestId('previous-step')).toHaveText(/^\|◂\s/);
  await expect(page.getByTestId('step-program')).toHaveText(/^▸\|\s/);
  await expect(page.getByTestId('reset-program')).toHaveText(/^↺\s/);
  const stage = card.getByTestId('office-stage');
  const run = card.getByTestId('run-program');
  const timeline = card.getByTestId('playback-timeline');
  const motif = card.getByTestId('chapter-motif');
  await expect(timeline).toBeVisible();

  for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 840 });
    const cardBox = (await card.boundingBox())!;
    const sceneBox = (await stage.boundingBox())!;
    const runBox = (await run.boundingBox())!;
    const timelineBox = (await timeline.boundingBox())!;
    const motifBox = (await motif.boundingBox())!;
    expect(runBox.y).toBeGreaterThan(sceneBox.y + sceneBox.height);
    expect(timelineBox.y).toBeGreaterThan(runBox.y + runBox.height);
    expect(motifBox.y).toBeGreaterThan(timelineBox.y + timelineBox.height);
    expect(motifBox.y + motifBox.height).toBeLessThan(cardBox.y + cardBox.height);
  }

  const speedToggle = card.getByTestId('playback-speed-toggle');
  await speedToggle.click();
  await card.getByTestId('playback-speed-0.5').click();
  await expect(speedToggle).toHaveAttribute('data-rate', '0.5');
  await card.getByTestId('open-chapter-file-note').click();
  await expect(card.getByTestId('chapter-file-note')).toHaveAttribute('open', '');
});

test('selects and remembers playback speed and supports keyboard focus', async ({ page }) => {
  await openWorkspace(page);
  await page.getByTestId('command-input').click();
  const toggle = page.getByTestId('playback-speed-toggle');
  const options = page.getByTestId('playback-speed-options');
  await expect(toggle).toHaveAttribute('data-rate', '1');

  await toggle.press('Enter');
  await expect(options.getByTestId('playback-speed-1')).toBeFocused();
  await options.getByTestId('playback-speed-1').press('Tab');
  await expect(options.getByTestId('playback-speed-2')).toBeFocused();
  await options.getByTestId('playback-speed-2').press('Escape');
  await expect(options).toBeHidden();
  await expect(toggle).toBeFocused();

  for (const rate of ['0.5', '2', '1', '5', '20']) {
    await toggle.click();
    await options.getByTestId(`playback-speed-${rate}`).click();
    await expect(options).toBeHidden();
    await expect(toggle).toHaveAttribute('data-rate', rate);
  }
  await page.reload();
  await expect(toggle).toHaveAttribute('data-rate', '20');
  await toggle.click();
  await expect(options.getByTestId('playback-speed-20')).toHaveAttribute('aria-pressed', 'true');
  await overwritePreference(page, 'playbackSpeed', 3);
  await page.reload();
  await expect(toggle).toHaveAttribute('data-rate', '1');
});

test.describe('playback speed on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('chooses a speed without starting playback', async ({ page }) => {
    await openWorkspace(page);
    await page.getByTestId('command-input').tap();
    const toggle = page.getByTestId('playback-speed-toggle');
    await toggle.tap();
    await page.getByTestId('playback-speed-2').tap();
    await expect(toggle).toHaveAttribute('data-rate', '2');
    await expect(page.getByTestId('run-program')).toBeEnabled();
    await expect(page.getByTestId('playback-timeline')).toBeHidden();
  });
});

test('uses the selected tempo for running and normal speed for individual steps', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const toggle = page.getByTestId('playback-speed-toggle');
  const chooseRate = async (rate: number) => {
    await toggle.click();
    await page.getByTestId(`playback-speed-${rate}`).click();
  };
  const stage = page.getByTestId('office-stage');
  const inputTread = page.getByTestId('input-conveyor').getByTestId('conveyor-tread');
  const run = page.getByTestId('run-program');
  const step = page.getByTestId('step-program');
  const timeline = page.getByTestId('playback-timeline');

  await chooseRate(0.5);
  await run.click();
  await expect(run).toHaveAttribute('data-action', 'pause');
  await expect.poll(() => inputTread.evaluate((element) => element.getAnimations()[0]?.playbackRate)).toBe(0.5);
  await chooseRate(2);
  await expect(run).toHaveAttribute('data-action', 'pause');
  await expect.poll(() => inputTread.evaluate((element) => element.getAnimations()[0]?.playbackRate)).toBe(2);
  await page.getByTestId('reset-program').click();

  await chooseRate(20);
  await step.click();
  await expect(timeline).toHaveValue('1');
  await expect(stage).toHaveAttribute('data-animation-speed', '1');
  await expect(step).toBeDisabled();
  await chooseRate(5);
  await expect(step).toBeEnabled();
  await expect(timeline).toHaveValue('1');
  const [firstPackage] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
  await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(firstPackage));
  await expect(stage).toHaveAttribute('data-animation-speed', '5');

  await chooseRate(20);
  await page.getByTestId('previous-step').click();
  await expect(timeline).toHaveValue('0');
  await expect(stage).toHaveAttribute('data-animation-speed', '1');
  await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(firstPackage));
  await expect(step).toBeEnabled();
  await expect(stage).toHaveAttribute('data-held-value', 'null');
  await expect(stage).toHaveAttribute('data-animation-speed', '20');
  await expect(toggle).toHaveAttribute('data-rate', '20');
});

test('explains why the warehouse speed score differs from the visible run', async ({ page }) => {
  const levelId = '32-warehouse-coordinates';
  await page.addInitScript(() => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array && values.length === 1) {
        values[0] = 3049956279;
        return values;
      }
      return getRandomValues(values);
    };
  });
  await seedProfile(page, {
    completed: ['31-carton-audit'],
    selectedLevelId: levelId,
    preferences: { reducedMotion: true },
  });
  await page.goto('/');
  await applyReference(page, levelId);

  await page.getByTestId('run-program').click();

  const result = page.getByTestId('success-dialog');
  await expect(result.getByTestId('visible-run-steps')).toHaveAttribute('data-steps', '109');
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-count', '491');
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-target', '471');
  await expect(result.getByTestId('challenge-speed')).toHaveAttribute('data-passed', 'false');
  await expect(result.getByTestId('speed-test-calculation')).toBeVisible();
  await expect(result.getByTestId('speed-test-calculation')).toContainText('145 + 346 = 491');
  await result.getByTestId('close-success-dialog').click();

  await expect(page.getByTestId('playback-timeline')).toHaveValue('109');
  await expect(page.getByTestId('playback-step-count')).toHaveAttribute('data-steps', '109');
  await expect(page.getByTestId('saved-speed-workload')).toHaveAttribute('data-count', '2');
  await expect(page.getByTestId('control-report').getByTestId('speed-test-calculation')).toContainText('145 + 346 = 491');
});

test('delivers the same packages and score at 2 and 20 times speed', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const run = page.getByTestId('run-program');
  const timeline = page.getByTestId('playback-timeline');
  const dialog = page.getByTestId('success-dialog');
  const stage = page.getByTestId('office-stage');
  const tread = page.getByTestId('input-conveyor').getByTestId('conveyor-tread');
  for (const rate of [2, 20]) {
    await page.getByTestId('playback-speed-toggle').click();
    await page.getByTestId(`playback-speed-${rate}`).click();
    await expect(run).toHaveAttribute('data-action', 'run');
    await expect(run).toBeEnabled();
    // Measure the browser animation rate independently of CI rendering and dialog latency.
    await expect(stage).toHaveAttribute('data-animation-speed', String(rate));
    await expect.poll(() => tread.evaluate((element) => element.getAnimations()[0]?.playbackRate)).toBe(rate);
    await run.click();
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByTestId('visible-run-steps')).toHaveAttribute('data-steps', '6');
    await expect(dialog.getByTestId('challenge-speed')).toHaveAttribute('data-count', '12');
    await dialog.getByTestId('speed-test-toggle').click();
    const cases = dialog.getByTestId('speed-test-case');
    await expect(cases).toHaveCount(2);
    await expect(cases.first()).toHaveAttribute('data-input', '[3,-7,0]');
    await expect(cases.first()).toHaveAttribute('data-steps', '6');
    await expect(cases.last()).toHaveAttribute('data-steps', '6');
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-output-count', '3');
    await dialog.getByTestId('close-success-dialog').click();
    await expect(timeline).toHaveValue('6');
  }
  await page.getByTestId('previous-step').click();
  await expect(timeline).toHaveValue('5');
  await expect(run).toHaveAttribute('data-action', 'resume');
  await timeline.press('End');
  await expect(timeline).toHaveValue('6');
  await expect(dialog).toBeHidden();
  await expect(run).toHaveAttribute('data-action', 'run');
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-output-count', '3');
});

test('pauses playback, changes tempo, single steps and resumes without restarting', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const stage = page.getByTestId('office-stage');
  const run = page.getByTestId('run-program');
  const status = page.getByTestId('stage-status');
  const toggle = page.getByTestId('playback-speed-toggle');
  const step = page.getByTestId('step-program');
  const timeline = page.getByTestId('playback-timeline');

  await toggle.click();
  await page.getByTestId('playback-speed-0.5').click();
  await run.click();
  await expect(timeline).toHaveValue('2');
  await run.click();
  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(status).toHaveAttribute('data-status', 'paused');
  await expect(timeline).toHaveValue('2');
  await expect(stage).toHaveAttribute('data-output-count', '1');
  await toggle.click();
  await page.getByTestId('playback-speed-5').click();
  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(timeline).toHaveValue('2');
  await expect(stage).toHaveAttribute('data-output-count', '1');
  await expect(page.getByTestId('success-dialog')).toBeHidden();
  await expect(step).toBeEnabled();
  await step.click();
  await expect(timeline).toHaveValue('3');
  await step.click();
  await expect(run).toBeEnabled();
  await expect(timeline).toHaveValue('4');
  await expect(stage).toHaveAttribute('data-output-count', '2');

  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(stage).toHaveAttribute('data-animation-speed', '5');
  await run.click();
  const dialog = page.getByTestId('success-dialog');
  await expect(dialog).toBeVisible();
  await expect(timeline).toHaveValue('6');
  await expect(stage).toHaveAttribute('data-output-count', '3');
  await dialog.getByTestId('close-success-dialog').click();
  await expect(run).toHaveAttribute('data-action', 'run');
  await expect(run).toBeEnabled();

  await page.getByTestId('reset-program').click();
  await expect(run).toHaveAttribute('data-action', 'run');
  await expect(timeline).toBeHidden();
  await expect(stage).toHaveAttribute('data-output-count', '0');
});

for (const mode of ['run', 'step']) {
  test(`stops on an empty OUTPUT after the final delivery in ${mode} mode`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openWorkspace(page);
    const run = page.getByTestId('run-program');
    const failure = page.getByTestId('failure-dialog');
    for (let index = 0; index < 3; index += 1) {
      await page.getByTestId('command-input').click();
      await page.getByTestId('command-output').click();
    }
    await page.getByTestId('command-output').click();

    if (mode === 'run') await run.click();
    else {
      const step = page.getByTestId('step-program');
      for (let index = 0; index < 6; index += 1) await step.click();
      await expect(step).toBeEnabled();
      await step.click();
    }
    await expect(failure).toHaveAttribute('data-error-code', 'empty-output');
    await expect(page.getByTestId('program-row').nth(6)).toHaveAttribute('aria-current', 'step');
    await expect(page.getByTestId('level-02-the-recurring-file')).toBeDisabled();
    await failure.getByTestId('close-failure-dialog').click();
    await expect(page.getByTestId('step-program')).toBeDisabled();
    await expect(run).toHaveAttribute('data-action', 'run');
    await expect(run).toBeEnabled();
    await run.click();
    await expect(failure).toHaveAttribute('data-error-code', 'empty-output');
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-output-count', '3');
    await failure.getByTestId('close-failure-dialog').click();
    await page.getByTestId('playback-timeline').press('Home');
    await page.getByTestId('playback-timeline').press('End');
    await expect(failure).toBeHidden();
  });
}

test('stops single stepping after the final delivery and can rewind to before it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  for (let index = 0; index < 3; index += 1) {
    await page.getByTestId('command-input').click();
    await page.getByTestId('command-output').click();
  }
  const step = page.getByTestId('step-program');
  const previous = page.getByTestId('previous-step');
  await expect(previous).toBeDisabled();
  for (let index = 0; index < 5; index += 1) await step.click();
  await expect(step).toBeEnabled();
  await step.click();
  await expect(step).toBeDisabled();
  const rows = page.getByTestId('program-row');
  await expect(rows.nth(5)).toHaveAttribute('aria-current', 'step');

  const slider = page.getByTestId('playback-timeline');
  const dialog = page.getByTestId('success-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('challenge-size')).toHaveAttribute('data-passed', 'true');
  await expect(dialog.getByTestId('challenge-speed')).toHaveAttribute('data-passed', 'true');
  await dialog.getByTestId('close-success-dialog').click();
  await expect(slider).toHaveValue('6');
  await previous.click();
  await expect(slider).toHaveValue('5');
  await expect(rows.nth(4)).toHaveAttribute('aria-current', 'step');
  await expect(step).toBeEnabled();
  await slider.press('End');
  await expect(slider).toHaveValue('6');
  await expect(step).toBeDisabled();
  await expect(dialog).toBeHidden();
  await slider.press('Home');
  await expect(slider).toHaveValue('0');
  await expect(rows.nth(4)).not.toHaveAttribute('aria-current', 'step');
  await expect(previous).toBeDisabled();
  await page.reload();
  await expect(page.getByTestId('level-02-the-recurring-file')).toBeEnabled();
});

test('allows the final empty INPUT step before reporting a looping program complete', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  await applyReference(page, '02-the-recurring-file');

  const step = page.getByTestId('step-program');
  for (let index = 0; index < 9; index += 1) await step.click();

  await expect(step).toBeEnabled();
  await expect(page.getByTestId('success-dialog')).toBeHidden();
  await step.click();
  await expect(page.getByTestId('success-dialog')).toBeVisible();
  await expect(page.getByTestId('playback-timeline')).toHaveValue('10');
});

test('reports the visible step limit before playback and offers the final state', { tag: '@sequential' }, async ({ page }) => {
  // Given
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  await page.getByTestId('command-jump').click();
  const run = page.getByTestId('run-program');
  const timeline = page.getByTestId('playback-timeline');
  const notice = page.getByTestId('playback-step-limit');

  // When
  await run.click();

  // Then
  await expect(notice).toBeVisible({ timeout: 3_000 });
  await expect(notice).toHaveAttribute('data-test-scope', 'visible');
  await expect(notice).toHaveAttribute('data-message-id', 'playbackVisibleStepLimit');
  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(timeline).toHaveValue('0');
  await expect(page.getByTestId('failure-dialog')).toBeHidden();

  await run.click();
  await expect(run).toHaveAttribute('data-action', 'pause');
  await expect(timeline).not.toHaveValue('0');

  await page.getByTestId('playback-final-state').click();
  await expect(timeline).toHaveValue('10001');
  await expect(page.getByTestId('playback-step-count')).toHaveAttribute('data-steps', '10000');
  await expect(timeline).toBeFocused();
  await expect(page.getByTestId('step-program')).toBeDisabled();
  await expect(page.getByTestId('level-03-stamp-order')).toBeDisabled();
  await expect(run).toHaveAttribute('data-action', 'run');

  await page.getByTestId('reset-program').click();
  await expect(notice).toBeHidden();
});

test('reports an additional test reaching the step limit without pausing the visible round', { tag: '@sequential' }, async ({ page }) => {
  // Given
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  const report = page.getByTestId('control-report-toggle');
  await report.click();
  await page.getByTestId('officezero-program-source').fill('INPUT\nOUTPUT\nINPUT\nOUTPUT\nINPUT\nOUTPUT\nINPUT\nagain:\nJUMP again');
  await page.getByTestId('officezero-program-apply').click();
  await report.click();
  await page.getByTestId('playback-speed-toggle').click();
  await page.getByTestId('playback-speed-2').click();
  const run = page.getByTestId('run-program');
  const notice = page.getByTestId('playback-step-limit');
  const stage = page.getByTestId('office-stage');
  const failure = page.getByTestId('failure-dialog');

  // When
  await run.click();

  // Then
  await expect(notice).toBeVisible({ timeout: 3_000 });
  await expect(notice).toHaveAttribute('data-test-scope', 'hidden');
  await expect(notice).toHaveAttribute('data-message-id', 'playbackHiddenStepLimit');
  await expect(run).toHaveAttribute('data-action', 'pause');
  await expect(stage).toHaveAttribute('data-animation-speed', '2');
  await expect(page.getByTestId('playback-final-state')).toBeHidden();
  await expect(failure).toHaveAttribute('data-test-scope', 'hidden');
  await expect(failure).toHaveAttribute('data-error-code', 'step-limit');
  await expect(stage).toHaveAttribute('data-output-count', '3');
  await expect(page.getByTestId('level-03-stamp-order')).toBeDisabled();
});

test('editing paused playback cancels the run without unlocking the next level', { tag: '@sequential' }, async ({ page }) => {
  await openWorkspace(page);
  for (let index = 0; index < 3; index += 1) {
    await page.getByTestId('command-input').click();
    await page.getByTestId('command-output').click();
  }
  const run = page.getByTestId('run-program');
  await run.click();
  await expect(run).toHaveAttribute('data-action', 'pause');
  await expect(page.getByTestId('program-row').first()).toHaveAttribute('aria-current', 'step');
  await run.click();
  await expect(run).toHaveAttribute('data-action', 'resume');
  await page.getByTestId('command-input').click();
  await expect(run).toHaveAttribute('data-action', 'run');
  await expect(page.getByTestId('playback-timeline')).toBeHidden();
  await expect(page.getByTestId('success-dialog')).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('level-02-the-recurring-file')).toBeDisabled();
});
