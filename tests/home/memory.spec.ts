import { expect, test } from './fixtures';
import { disableSolutionAutoload, expectOrder, seedProgress } from './helpers';

test('keeps board names when clearing code and restores them after a source import', async ({ page }) => {
  // Given
  await seedProgress(page, '01-the-intake-switch', '03-stamp-order');
  await page.goto('/');
  await page.getByTestId('level-04-the-interim-archive').click();
  const slot = page.getByTestId('board-memory-0');
  await slot.click();
  const input = page.getByTestId('memory-name-input');
  await expect(input).toBeFocused();
  await input.fill('counter');
  await expect(input).toHaveValue('counte');
  await input.fill('cnt');
  await input.press('Enter');
  await expect(slot).toHaveAttribute('data-name', 'cnt');
  await page.getByTestId('program-undo').click();
  await expect(slot).toHaveAttribute('data-name', '');
  await page.getByTestId('program-redo').click();
  await expect(slot).toHaveAttribute('data-name', 'cnt');
  await page.getByTestId('command-input').click();

  // When
  await page.getByTestId('clear-program').click();

  // Then
  await expect(slot).toHaveAttribute('data-name', 'cnt');
  await page.reload();
  await expect(slot).toHaveAttribute('data-name', 'cnt');
  await page.getByTestId('control-report-toggle').click();
  const source = page.getByTestId('officezero-program-source');
  await expect(source).toHaveValue(/MEM 0 cnt/);
  await source.fill('INPUT');
  await page.getByTestId('officezero-program-apply').click();
  await expect(slot).toHaveAttribute('data-name', '');
  await page.getByTestId('program-undo').click();
  await expect(slot).toHaveAttribute('data-name', 'cnt');
  await slot.click();
  await page.getByTestId('delete-memory-name').click();
  await expect(slot).toHaveAttribute('data-name', '');
});

test('pauses a running workflow and keeps the current step when renaming a slot', async ({ page }) => {
  // Given
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?debug=1');
  await page.getByTestId('level-04-the-interim-archive').click();
  const run = page.getByTestId('run-program');
  const timeline = page.getByTestId('playback-timeline');
  await page.getByTestId('playback-speed-toggle').click();
  await page.getByTestId('playback-speed-0.5').click();
  await run.click();
  await expect(run).toHaveAttribute('data-action', 'pause');

  // When
  await page.getByTestId('board-memory-0').click();
  const input = page.getByTestId('memory-name-input');
  await expect(input).toBeFocused();
  await expect(run).toHaveAttribute('data-action', 'resume');
  const position = await timeline.inputValue();
  await input.fill('sum');
  await input.press('Enter');

  // Then
  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(timeline).toHaveValue(position);
  await page.getByTestId('program-undo').click();
  await expect(page.getByTestId('board-memory-0')).toHaveAttribute('data-name', '');
  await expect(run).toHaveAttribute('data-action', 'resume');
  await expect(timeline).toHaveValue(position);
});

test('edits an indirect address and restores prefilled memory on rewind and reset', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '33-label-digits');
  await page.goto('/');
  await page.getByTestId('level-34-channel-codes').click();
  const stage = page.getByTestId('office-stage');
  await expect(stage).toHaveAttribute('data-memory-values', '{"0":"K","1":"M","2":"R","3":"V"}');
  await page.getByTestId('command-load').click();
  const operand = page.getByTestId('instruction-operand');
  await expect(operand).toHaveText('0');
  await operand.click();
  await page.getByTestId('address-mode-indirect').click();
  await page.getByTestId('memory-slot-4').click();
  await expect(operand).toHaveAttribute('data-address-mode', 'indirect');
  await expect(operand).toHaveText('[4]');
  await page.reload();
  await expect(operand).toHaveText('[4]');
  await page.getByTestId('control-report-toggle').click();
  await expect(page.getByTestId('officezero-program-source')).toHaveValue(/LOAD \[4\]/);
  await page.getByTestId('run-program').click();
  const failure = page.getByTestId('failure-dialog');
  await expect(failure).toHaveAttribute('data-error-code', 'invalid-indirect-address');
  await failure.getByTestId('close-failure-dialog').click();
  await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nSTORE 4\nOUTPUT\nLOAD [4]\nOUTPUT\nJUMP a');
  await page.getByTestId('officezero-program-apply').click();
  await page.getByTestId('run-program').click();
  await page.getByTestId('success-dialog').getByTestId('next-level').click();

  const initialStock = '{"1":10,"2":20,"3":30}';
  await expect(stage).toHaveAttribute('data-memory-values', initialStock);
  if (!(await page.getByTestId('control-report-body').isVisible())) await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nSTORE 0\nINPUT\nADD [0]\nSTORE [0]\nOUTPUT\nJUMP a');
  await page.getByTestId('officezero-program-apply').click();
  const [address, quantity] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
  const step = page.getByTestId('step-program');
  for (let index = 0; index < 5; index++) await step.click();
  const timeline = page.getByTestId('playback-timeline');
  await expect(timeline).toHaveValue('5');
  const updated = { ...JSON.parse(initialStock), 0: address, [address]: address * 10 + quantity };
  await expect(stage).toHaveAttribute('data-memory-values', JSON.stringify(updated));
  await timeline.press('Home');
  await expect(stage).toHaveAttribute('data-memory-values', initialStock);
  await timeline.press('End');
  await expect(stage).toHaveAttribute('data-memory-values', JSON.stringify(updated));
  await page.getByTestId('reset-program').click();
  await expect(stage).toHaveAttribute('data-memory-values', initialStock);
});

test('shows the signed bump at the direct and resolved memory slots', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  await page.getByTestId('level-36-stamp-ring').click();
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('BUMP UP 5\nSTORE 0\nBUMP DOWN [0]\nOUTPUT');
  await page.getByTestId('officezero-program-apply').click();
  const stage = page.getByTestId('office-stage');
  const step = page.getByTestId('step-program');
  await step.click();
  await expect(stage).toHaveAttribute('data-bump', '+1');
  await expect(stage).toHaveAttribute('data-worker-target', 'memory-5');
  await expect(stage).toHaveAttribute('data-held-value', '5');
  await step.click();
  await expect(stage).toHaveAttribute('data-worker-target', 'memory-0');
  await step.click();
  await expect(stage).toHaveAttribute('data-bump', '-1');
  await expect(stage).toHaveAttribute('data-worker-target', 'memory-5');
  await expect(stage).toHaveAttribute('data-held-value', '4');
  await expect(stage).toHaveAttribute('data-bump', '');
  await expect(stage).toHaveAttribute('data-memory-values', '{"0":5,"1":"K","2":"M","3":"R","5":4}');
  await page.getByTestId('previous-step').click();
  await expect(stage).toHaveAttribute('data-worker-target', 'memory-0');
  await expect(stage).toHaveAttribute('data-highlighted-memory', '0');
  await expect(stage).toHaveAttribute('data-held-value', '5');
});

test('keeps warehouse columns aligned between the belts on compact screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedProgress(page, '31-carton-audit');
  await page.goto('/');
  await page.getByTestId('level-32-warehouse-coordinates').click();

  const stage = page.getByTestId('office-stage');
  await expect(stage).toHaveAttribute('data-compact', 'true');
  const positions: { address: number; x: number; y: number }[] =
    JSON.parse((await stage.getAttribute('data-warehouse-positions'))!);
  expect(positions).toHaveLength(20);
  for (const [index, slot] of positions.entries()) {
    const row = Math.floor(index / 4);
    const column = index % 4;
    expect(slot.address).toBe(row * 4 + (row % 2 ? 3 - column : column));
    expect(slot.x).toBe(positions[column].x);
    expect(slot.y).toBe(positions[row * 4].y);
    expect(slot.x - 52).toBeGreaterThan(243);
    expect(slot.x + 52).toBeLessThan(1040 - 243);
    if (column) expect(slot.x - positions[index - 1].x).toBeGreaterThan(104);
    if (row) expect(slot.y - positions[index - 4].y).toBeGreaterThan(46);
  }
});

test('matches the warehouse floor and selectable addresses to the four-column zigzag', async ({ page }) => {
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  await page.getByTestId('level-32-warehouse-coordinates').click();
  const stage = page.getByTestId('office-stage');
  const rows = [[0, 1, 2, 3], [7, 6, 5, 4], [8, 9, 10, 11], [15, 14, 13, 12], [16, 17, 18, 19]];
  await expect(stage).toHaveAttribute('data-warehouse-rows', JSON.stringify(rows));
  await page.getByTestId('command-load').click();
  const operand = page.getByTestId('instruction-operand');
  await operand.click();
  const picker = page.getByTestId('memory-slot-picker');
  await expect(picker.getByTestId(/^memory-slot-\d+$/)).toHaveCount(7);
  for (const [upper, lower] of [[1, 6], [2, 5], [3, 4]]) {
    const top = (await picker.getByTestId(`memory-slot-${upper}`).boundingBox())!;
    const bottom = (await picker.getByTestId(`memory-slot-${lower}`).boundingBox())!;
    expect(bottom.x).toBeCloseTo(top.x, 0);
    expect(bottom.y).toBeGreaterThan(top.y);
  }
  await picker.getByTestId('memory-slot-5').click();
  await expect(operand).toHaveAttribute('data-address', '5');
  await page.getByTestId('command-output').click();
  await page.getByTestId('step-program').click();
  await expect(stage).toHaveAttribute('data-worker-target', 'memory-5');
  await expect(stage).toHaveAttribute('data-held-value', '4');
  await expect(stage).toHaveAttribute('data-highlighted-memory', '5');
  await expect(stage.getByTestId('office-worker')).toBeVisible();
  const worker = (await stage.getByTestId('office-worker').boundingBox())!;
  const canvas = (await stage.getByTestId('office-canvas').boundingBox())!;
  const slots: { address: number; x: number; y: number }[] = JSON.parse((await stage.getAttribute('data-warehouse-positions'))!);
  const slot = slots.find(slot => slot.address === 5)!;
  const distance = (worker.x + worker.width / 2 - canvas.x) * 1200 / canvas.width - slot.x;
  expect(Math.abs(distance)).toBeLessThan(2);
  const verticalOffset = (worker.y + worker.height / 2 - canvas.y) * 1200 / canvas.width - slot.y;
  expect(verticalOffset).toBeGreaterThan(24);
  expect(verticalOffset).toBeLessThan(34);
  const character = stage.getByTestId('office-worker');
  await expect(character).toHaveAttribute('data-fading', 'false');
  const variant = await character.getAttribute('data-variant');
  const fadeStart = Date.now();
  await character.hover();
  await expect(character).toHaveAttribute('data-fading', 'true');
  await expect(character).toHaveAttribute('data-fading', 'false');
  expect(Date.now() - fadeStart).toBeGreaterThan(2000);
  expect(await character.evaluate(element => element.matches(':hover'))).toBe(true);
  await character.click();
  await expect(character).not.toHaveAttribute('data-variant', variant!);
  await expect(stage).toHaveAttribute('data-held-value', '4');
  await expect(character).toHaveAttribute('data-fading', 'false');
  await page.getByTestId('previous-step').click();
  await expect(stage).toHaveAttribute('data-highlighted-memory', '');
});

test('shows only the memory slots declared by the current level', async ({ page }) => {
  await seedProgress(page, '01-the-intake-switch', '03-stamp-order');
  await page.goto('/');
  await page.getByTestId('level-04-the-interim-archive').click();
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-memory-slots', '[0,1,2,3,4,5]');
  await page.getByTestId('level-02-the-recurring-file').click();
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-memory-slots', '[]');
});

test('allows loading memory in the entry-number editor and workflow import', async ({ page }) => {
  await seedProgress(page, '17-letter-distance');
  await page.goto('/');
  await page.getByTestId('level-18-correcting-the-scan-order').click();

  await expect(page.getByTestId('command-load')).toBeVisible();
  await page.getByTestId('open-command-guide').click();
  const guide = page.getByTestId('command-guide');
  await expectOrder(guide.getByTestId('command-guide-entry'), 'add', 'bumpUp', 'input', 'jump', 'load', 'output', 'store', 'sub');
  await guide.getByTestId('close-command-guide').click();

  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('LOAD 1');
  await page.getByTestId('officezero-program-apply').click();
  await expectOrder(page.getByTestId('program-row'), 'load');
  await expect(page.getByTestId('instruction-operand')).toHaveAttribute('data-address', '1');
});

test('discards the step history immediately when a memory operand is edited', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '01-the-intake-switch', '03-stamp-order');
  await page.goto('/');
  await page.getByTestId('level-04-the-interim-archive').click();
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();
  await page.getByTestId('command-store').click();

  const step = page.getByTestId('step-program');
  const slider = page.getByTestId('playback-timeline');
  const rows = page.getByTestId('program-row');
  await step.click();
  await expect(slider).toHaveValue('1');
  await expect(rows.first()).toHaveAttribute('aria-current', 'step');
  const packages = await page.getByTestId('office-stage').getAttribute('data-input-packages');

  const operand = page.getByTestId('instruction-operand');
  const picker = page.getByTestId('memory-slot-picker');
  await operand.focus();
  await page.keyboard.press('Enter');
  await expect(picker).toBeVisible();
  await expect(picker.getByTestId('memory-slot-0')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(operand).toBeFocused();
  await expect(slider).toHaveValue('1');

  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(picker.getByTestId('memory-slot-1')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(picker).toBeHidden();
  await expect(operand).toHaveAttribute('data-address', '1');
  await expect(slider).toBeHidden();
  await expect(page.getByTestId('previous-step')).toBeDisabled();
  await expect(rows.first()).not.toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('office-stage')).toHaveAttribute('data-input-packages', packages!);
  await step.click();
  await expect(slider).toHaveValue('1');
  await expect(rows.first()).toHaveAttribute('aria-current', 'step');
});

for (const mobile of [false, true]) {
  test.describe(mobile ? 'large floor on touch' : 'large floor on desktop', () => {
    if (mobile) test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

    test('selects and writes to slot 24', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('/?debug=1');
      await disableSolutionAutoload(page);
      await page.getByTestId('level-45-sorting-central').click();
      const stage = page.getByTestId('office-stage');
      const slots = Array.from({ length: 25 }, (_, index) => index);
      await expect(stage).toHaveAttribute('data-memory-slots', JSON.stringify(slots));
      await page.getByTestId('command-input').click();
      await page.getByTestId('command-store').click();
      const operand = page.getByTestId('instruction-operand');
      await operand.click();
      const option = page.getByTestId('memory-slot-picker').getByTestId('memory-slot-24');
      if (mobile) await option.tap();
      else await option.click();
      await expect(operand).toHaveAttribute('data-address', '24');
      const [input] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
      await page.getByTestId('step-program').click();
      await page.getByTestId('step-program').click();
      await expect(stage).toHaveAttribute('data-memory-values', JSON.stringify({ 20: 0, 21: 1, 24: input }));
    });
  });
}

test.describe('touch memory address picker', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('keeps the worker opaque and switches it by touch at a memory slot', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '31-carton-audit');
    await page.goto('/');
    await page.getByTestId('level-32-warehouse-coordinates').tap();
    await page.getByTestId('command-load').tap();
    await page.getByTestId('instruction-operand').tap();
    await page.getByTestId('memory-slot-5').tap();
    await page.getByTestId('command-output').tap();
    await page.getByTestId('step-program').tap();
    const character = page.getByTestId('office-worker');
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-held-value', '4');
    await expect(character).toHaveAttribute('data-fading', 'false');
    const variant = await character.getAttribute('data-variant');

    await character.tap();

    await expect(character).not.toHaveAttribute('data-variant', variant!);
    await expect(character).toHaveAttribute('data-fading', 'false');
    await expect(page.getByTestId('office-stage')).toHaveAttribute('data-held-value', '4');
  });

  test('selects a memory address for STORE and ADD', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '04-the-interim-archive');
    await page.goto('/');
    await page.getByTestId('level-05-one-chair-two-receipts').tap();
    await page.getByTestId('command-store').tap();
    await page.getByTestId('command-add').tap();

    const operands = page.getByTestId('instruction-operand');
    const picker = page.getByTestId('memory-slot-picker');
    await expect(operands.first()).toHaveText('0');
    await expect(operands.first().getByTestId('operand-chevron')).toBeVisible();
    await operands.first().tap();
    const triggerBounds = (await operands.first().boundingBox())!;
    const pickerBounds = (await picker.boundingBox())!;
    expect(pickerBounds.x + pickerBounds.width).toBeCloseTo(triggerBounds.x + triggerBounds.width, 0);
    const memorySlots: number[] = JSON.parse((await page.getByTestId('office-stage').getAttribute('data-memory-slots')) ?? '[]');
    const options = picker.getByTestId(/^memory-slot-\d+$/);
    await expect(options).toHaveCount(memorySlots.length);
    expect(await options.evaluateAll((buttons) => buttons.map((button) => Number(button.getAttribute('data-address'))))).toEqual(memorySlots);
    await expect(options).toHaveText(memorySlots.map(String));
    await expect(picker.getByTestId('memory-slot-0')).toHaveAttribute('aria-pressed', 'true');
    await picker.getByTestId('memory-slot-4').tap();
    await expect(operands.first()).toHaveAttribute('data-address', '4');
    await expect(operands.first()).toHaveText('4');
    await expect(picker).toBeHidden();

    await operands.last().tap();
    await page.getByTestId('instruction-handle').last().tap();
    await expect(picker).toBeHidden();
    await expect(operands.last()).toHaveAttribute('data-address', '0');
    await operands.last().tap();
    await picker.getByTestId('memory-slot-2').tap();
    await expect(operands.last()).toHaveAttribute('data-address', '2');
    await page.getByTestId('program-undo').tap();
    await expect(operands.last()).toHaveAttribute('data-address', '0');
    await expect(operands.first()).toHaveAttribute('data-address', '4');
  });
});
