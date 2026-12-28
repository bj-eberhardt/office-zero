import { expect, test } from './fixtures';
import { applyReference, openWorkspace, seedProgress } from './helpers';

test('rerolls complete zero-terminated batches', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '20-batch-closeout');
  await page.goto('/');
  await page.getByTestId('level-21-batch-ledger').click();
  await page.getByTestId('control-report-toggle').click();
  const input = page.getByTestId('report-input-values');
  const first = await input.getAttribute('data-values');
  await page.getByTestId('new-packages').click();
  await expect(input).not.toHaveAttribute('data-values', first!);
  const packages: number[] = JSON.parse((await input.getAttribute('data-values')) ?? '[]');
  expect(packages).toHaveLength(7);
  expect(packages.at(-1)).toBe(0);
  const batches: number[][] = [[]];
  for (const value of packages.slice(0, -1)) {
    if (value === 0) batches.push([]);
    else batches.at(-1)!.push(value);
  }
  const expected = batches.flatMap((batch) => [batch.length, batch.reduce((sum, value) => sum + value, 0)]);
  await expect(page.getByTestId('report-expected-values')).toHaveAttribute('data-values', JSON.stringify(expected));
});

for (const operation of ['ADD', 'SUB'] as const) {
  test(`shows ${operation} as three packages and merges them into the result`, { tag: '@sequential' }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?debug=1');
    await page.getByTestId(operation === 'ADD' ? 'level-05-one-chair-two-receipts' : 'level-09-double-advance').click();
    await page.getByTestId('control-report-toggle').click();
    await page.getByTestId('officezero-program-source').fill(`INPUT\nSTORE 0\nINPUT\n${operation} 0\nOUTPUT`);
    await page.getByTestId('officezero-program-apply').click();
    const stage = page.getByTestId('office-stage');
    const [stored, held] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
    const result = operation === 'ADD' ? held + stored : held - stored;
    const expression = JSON.stringify([held, operation === 'ADD' ? '+' : '−', stored]);
    // Sample every animation frame because the equation is visible for only 260 ms.
    const expectCalculation = () => page.waitForFunction(
      expected => document.querySelector('[data-testid="office-stage"]')?.getAttribute('data-calculation') === expected,
      expression,
      { timeout: 5000 },
    );
    const step = page.getByTestId('step-program');
    const timeline = page.getByTestId('playback-timeline');

    for (let index = 0; index < 3; index++) await step.click();
    await expect(step).toBeEnabled();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await step.click();
    await expectCalculation();
    await expect(stage).toHaveAttribute('data-worker-target', 'memory-0');
    await expect(stage).toHaveAttribute('data-highlighted-memory', '0');
    await expect(stage).toHaveAttribute('data-calculation', '');
    await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(result));
    await expect(stage).toHaveAttribute('data-memory-values', JSON.stringify({ 0: stored }));
    await expect(timeline).toHaveValue('4');

    if (operation === 'SUB') return;

    await timeline.press('ArrowLeft');
    await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(held));
    await timeline.press('End');
    await expect(stage).toHaveAttribute('data-worker-target', 'memory-0');
    await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(result));
    await expect(stage).toHaveAttribute('data-calculation', '');

    await timeline.press('ArrowLeft');
    await step.click();
    await expectCalculation();
    await timeline.press('Home');
    await expect(stage).toHaveAttribute('data-calculation', '');
    await expect(stage).toHaveAttribute('data-held-value', 'null');
    await timeline.press('End');
    await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(result));

    await timeline.press('ArrowLeft');
    await step.click();
    await expectCalculation();
    await page.getByTestId('reset-program').evaluate((button: HTMLButtonElement) => button.click());
    await expect(stage).toHaveAttribute('data-calculation', '');
    await expect(stage).toHaveAttribute('data-held-value', 'null');
    await expect(stage).toHaveAttribute('data-memory-values', '{}');
    await expect(page.getByTestId('stage-status')).toHaveAttribute('data-status', 'ready');
  });
}

test('completes arithmetic directly with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.getByTestId('level-05-one-chair-two-receipts').click();
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('INPUT\nSTORE 0\nINPUT\nADD 0\nOUTPUT');
  await page.getByTestId('officezero-program-apply').click();
  const stage = page.getByTestId('office-stage');
  const [stored, held] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
  const step = page.getByTestId('step-program');

  for (let index = 0; index < 4; index++) await step.click();

  await expect(page.getByTestId('stage-status')).toHaveAttribute('data-status', 'ready');
  await expect(stage).toHaveAttribute('data-calculation', '');
  await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(held + stored));
});

test('shows the input and output conveyors with a three-package queue', async ({ page }) => {
  await openWorkspace(page);
  await expect(page.getByTestId('input-conveyor')).toBeVisible();
  await expect(page.getByTestId('input-pickup-opening')).toBeVisible();
  await expect(page.getByTestId('output-conveyor')).toBeVisible();
  await expect(page.getByTestId('output-dropoff-opening')).toBeVisible();
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-memory-slots', '[]');
  await expect(page.getByTestId('office-canvas')).toBeVisible();
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-input-packages', /^\[-?\d+,-?\d+,-?\d+\]$/);
  await expect(page.getByTestId('stage-status')).toHaveAttribute('data-status', 'ready');
});

test('preserves queued values when stepping, rewinding and running the pneumatic post', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '04-the-interim-archive');
  await page.goto('/');
  await page.getByTestId('level-05-one-chair-two-receipts').click();
  const stage = page.getByTestId('office-stage');
  await expect(stage).toHaveAttribute('data-transport', 'pneumatic-post');
  await expect(page.getByTestId('input-conveyor')).toHaveCount(0);
  const [first] = JSON.parse((await stage.getAttribute('data-input-packages'))!);

  await applyReference(page, '05-one-chair-two-receipts');
  await page.getByTestId('step-program').click();
  await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(first));
  await page.getByTestId('previous-step').click();
  await expect(stage).toHaveAttribute('data-held-value', 'null');

  const expected = JSON.parse((await page.getByTestId('report-expected-values').getAttribute('data-values'))!);
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('success-dialog')).toBeVisible();
  await expect(stage).toHaveAttribute('data-output-count', String(expected.length));
  await page.getByTestId('close-success-dialog').click();
  await page.getByTestId('reset-program').click();
  await expect(stage).toHaveAttribute('data-output-count', '0');
});

test('advances a full conveyor before depositing the next output package', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await page.getByTestId('level-21-batch-ledger').click();
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nOUTPUT\nJUMP a');
  await page.getByTestId('officezero-program-apply').click();
  const stage = page.getByTestId('office-stage');
  const stageStatus = page.getByTestId('stage-status');
  const step = page.getByTestId('step-program');
  const timeline = page.getByTestId('playback-timeline');

  await page.getByTestId('playback-speed-toggle').click();
  await page.getByTestId('playback-speed-20').click();
  await page.getByTestId('run-program').click();
  // The seventh INPUT is instruction 19, immediately before the full-belt OUTPUT.
  await timeline.fill('19');
  await expect(stageStatus).toHaveAttribute('data-status', 'ready');
  await expect(stage).toHaveAttribute('data-output-count', '6');
  await expect(stage).not.toHaveAttribute('data-exiting-output', /./);

  const inbox: number[] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
  const held = JSON.stringify(inbox[6]);
  await expect(stage).toHaveAttribute('data-held-value', held);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  const phases = await page.evaluate(() => new Promise<string[][]>((resolve) => {
    const stage = document.querySelector<HTMLElement>('[data-testid="office-stage"]')!;
    const step = document.querySelector<HTMLButtonElement>('[data-testid="step-program"]')!;
    const phases: string[][] = [];
    const observer = new MutationObserver(() => {
      const { outputPhase, exitingOutput, heldValue, outputCount } = stage.dataset;
      if (outputPhase) phases.push([outputPhase, exitingOutput ?? '', heldValue ?? '']);
      if (outputCount === '7') {
        observer.disconnect();
        resolve(phases);
      }
    });
    observer.observe(stage, { attributeFilter: ['data-output-phase', 'data-output-count'] });
    step.click();
  }));
  expect(phases).toEqual([['advance', '0', held], ['deposit', '', 'null']]);

  await expect(stageStatus).toHaveAttribute('data-status', 'ready');
  await expect(stage).toHaveAttribute('data-output-count', '7');
  await expect(stage).not.toHaveAttribute('data-exiting-output', /./);

  await timeline.press('ArrowLeft');
  await expect(stage).toHaveAttribute('data-output-count', '6');
  await page.evaluate(() => new Promise<void>((resolve) => {
    const stage = document.querySelector<HTMLElement>('[data-testid="office-stage"]')!;
    const step = document.querySelector<HTMLButtonElement>('[data-testid="step-program"]')!;
    const timeline = document.querySelector<HTMLInputElement>('[data-testid="playback-timeline"]')!;
    const observer = new MutationObserver(() => {
      if (stage.dataset.exitingOutput !== '0') return;
      observer.disconnect();
      timeline.value = '0';
      timeline.dispatchEvent(new Event('input', { bubbles: true }));
      resolve();
    });
    observer.observe(stage, { attributeFilter: ['data-exiting-output'] });
    step.click();
  }));
  await expect(stage).toHaveAttribute('data-output-count', '0');
  await expect(stage).not.toHaveAttribute('data-exiting-output', /./);
  await expect(stage).not.toHaveAttribute('data-output-phase', /./);
  await timeline.press('End');
  await expect(stage).toHaveAttribute('data-output-count', '7');
  await expect(stage).not.toHaveAttribute('data-exiting-output', /./);
});

test('rerolls four accounting packages and recalculates both target sums', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '04-the-interim-archive');
  await page.goto('/');
  await page.getByTestId('level-05-one-chair-two-receipts').click();
  await page.getByTestId('control-report-toggle').click();
  const stage = page.getByTestId('office-stage');
  const input = page.getByTestId('report-input-values');
  const expected = page.getByTestId('report-expected-values');
  const firstRound = await input.getAttribute('data-values');

  await page.getByTestId('new-packages').click();
  await expect(input).not.toHaveAttribute('data-values', firstRound!);
  const packages = await input.getAttribute('data-values');
  const values: number[] = JSON.parse(packages ?? '[]');
  expect(values).toHaveLength(4);
  await expect(stage).toHaveAttribute('data-input-packages', packages!);
  await expect(expected).toHaveAttribute('data-values', JSON.stringify([values[0] + values[1], values[2] + values[3]]));

  await applyReference(page, '05-one-chair-two-receipts');
  await page.getByTestId('run-program').click();
  const success = page.getByTestId('success-dialog');
  await expect(success).toBeVisible();
  await expect(success.getByTestId('challenge-size')).toHaveAttribute('data-passed', 'true');
  // Two benchmark runs each execute two six-command loops and one final INPUT.
  const speed = success.getByTestId('challenge-speed');
  await expect(speed).toHaveAttribute('data-count', '26');
  await expect(speed).toHaveAttribute('data-target', '20');
  await expect(speed).toHaveAttribute('data-passed', 'false');
});
