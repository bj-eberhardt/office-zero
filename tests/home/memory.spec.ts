import { expect, test } from './fixtures';
import { disableSolutionAutoload, expectOrder, seedProgress } from './helpers';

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

  test('selects a memory address for STORE and ADD', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '04-the-interim-archive');
    await page.goto('/');
    await page.getByTestId('level-05-one-chair-two-receipts').tap();
    await page.getByTestId('command-store').tap();
    await page.getByTestId('command-add').tap();

    const operands = page.getByTestId('instruction-operand');
    const picker = page.getByTestId('memory-slot-picker');
    await expect(operands.first()).toHaveText('[0]');
    await expect(operands.first().getByTestId('operand-chevron')).toBeVisible();
    await operands.first().tap();
    const triggerBounds = (await operands.first().boundingBox())!;
    const pickerBounds = (await picker.boundingBox())!;
    expect(pickerBounds.x + pickerBounds.width).toBeCloseTo(triggerBounds.x + triggerBounds.width, 0);
    const memorySlots: number[] = JSON.parse((await page.getByTestId('office-stage').getAttribute('data-memory-slots')) ?? '[]');
    const options = picker.getByTestId(/^memory-slot-\d+$/);
    await expect(options).toHaveCount(memorySlots.length);
    expect(await options.evaluateAll((buttons) => buttons.map((button) => Number(button.getAttribute('data-address'))))).toEqual(memorySlots);
    await expect(options).toHaveText(memorySlots.map((slot) => `[${slot}]`));
    await expect(picker.getByTestId('memory-slot-0')).toHaveAttribute('aria-pressed', 'true');
    await picker.getByTestId('memory-slot-4').tap();
    await expect(operands.first()).toHaveAttribute('data-address', '4');
    await expect(operands.first()).toHaveText('[4]');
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
