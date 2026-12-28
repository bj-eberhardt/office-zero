import { expect, test } from './fixtures';
import { disableSolutionAutoload, expectOrder, openWorkspace, seedProgress } from './helpers';

test('opens the first mission and clears every command from the workflow', async ({ page }) => {
  await openWorkspace(page);
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expect(page.getByTestId('program-editor')).toBeVisible();
  await expect(page.getByTestId('command-input')).toBeVisible();
  await expect(page.getByTestId('command-output')).toBeVisible();
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();

  const clearButton = page.getByTestId('clear-program');
  await expect(page.getByTestId('program-row')).toHaveCount(2);
  await expect(clearButton.getByTestId('clear-program-icon')).toBeVisible();
  await expect(clearButton).toHaveAttribute('data-message-id', 'clearProgram');
  await clearButton.click();

  await expect(page.getByTestId('program-row')).toHaveCount(0);
  await expect(clearButton).toBeDisabled();
});

test('can build and evaluate the first level', { tag: '@sequential' }, async ({ page }) => {
  await openWorkspace(page);
  for (let index = 0; index < 3; index += 1) {
    await page.getByTestId('command-input').click();
    await page.getByTestId('command-output').click();
  }
  await page.getByTestId('command-comment').click();
  const comment = page.getByTestId('comment-dialog-textarea');
  await comment.fill('Check each package');
  await page.getByTestId('save-comment').press('Enter');
  await page.getByTestId('run-program').click();
  const rows = page.getByTestId('program-row');
  await expect(page.getByTestId('comment-row')).toHaveCount(1);
  await expect(rows).toHaveCount(6);
  await expect(rows.nth(0)).toHaveAttribute('aria-current', 'step');
  await expect(rows.nth(1)).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('run-result')).toHaveAttribute('data-outcome', 'passed');
  await page.getByTestId('playback-speed-toggle').click();
  await page.getByTestId('playback-speed-20').click();
  const successDialog = page.getByTestId('success-dialog');
  await expect(successDialog).toBeVisible({ timeout: 12_000 });
  await expect(successDialog.getByTestId('next-level-preview')).toHaveAttribute('data-level-id', '02-the-recurring-file');
  await expect(successDialog.getByTestId('challenge-size')).toHaveAttribute('data-count', '6');
  await expect(successDialog.getByTestId('challenge-size')).toHaveAttribute('data-target', '6');
  await expect(successDialog.getByTestId('challenge-speed')).toHaveAttribute('data-count', '12');
  await expect(successDialog.getByTestId('challenge-speed')).toHaveAttribute('data-target', '12');
  await successDialog.getByTestId('next-level').click();
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
  await page.reload();
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
});

test('previews new and reordered commands at their drop position', async ({ page }) => {
  await openWorkspace(page);
  const rows = page.getByTestId('program-row');
  const preview = page.getByTestId('drop-preview');
  const list = page.getByTestId('program-list');
  const input = page.getByTestId('command-input');
  const output = page.getByTestId('command-output');

  await input.dragTo(list);
  await expectOrder(rows, 'input');

  const end = (await list.getByTestId('program-drop-end').boundingBox())!;
  await output.hover();
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 8 });
  await page.mouse.move(end.x + end.width / 2 + 1, end.y + end.height / 2);
  await expect(preview).toHaveAttribute('data-line', '2');
  await expect(preview).toHaveAttribute('data-op', 'output');
  await expect(rows).toHaveCount(1);
  await page.mouse.up();
  await expectOrder(rows, 'input', 'output');
  await expect(preview).toBeHidden();

  const first = (await rows.nth(0).boundingBox())!;
  await rows.nth(1).getByTestId('instruction-handle').hover();
  await page.mouse.down();
  await page.mouse.move(first.x + 50, first.y + 4, { steps: 8 });
  await page.mouse.move(first.x + 51, first.y + 4);
  await expect(preview).toHaveAttribute('data-line', '1');
  await expect(preview).toHaveAttribute('data-op', 'output');
  await page.mouse.up();
  await expectOrder(rows, 'output', 'input');
  await page.getByTestId('program-undo').click();
  await expectOrder(rows, 'input', 'output');
  await rows.nth(1).getByTestId('instruction-handle').press('ArrowUp');
  await expectOrder(rows, 'output', 'input');
});

test('restores a program’s undo and redo history after reload', { tag: '@sequential' }, async ({ page }) => {
  await openWorkspace(page);
  const rows = page.getByTestId('program-row');
  const undo = page.getByTestId('program-undo');
  const redo = page.getByTestId('program-redo');
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();
  await undo.click();
  await expectOrder(rows, 'input');

  await page.reload();
  await expectOrder(rows, 'input');
  await expect(undo).toBeEnabled();
  await redo.click();
  await expectOrder(rows, 'input', 'output');

  await page.reload();
  await expectOrder(rows, 'input', 'output');
  await undo.click();
  await undo.click();
  await expect(rows).toHaveCount(0);
  await page.getByTestId('command-output').click();
  await expect(redo).toBeDisabled();
});

test('floats and minimizes the workflow panel only when the desktop layout no longer fits', async ({ page }) => {
  const panel = page.getByTestId('workflow-panel');
  const toggle = page.getByTestId('workflow-toggle');
  const content = page.locator('#workflow-editor-content');

  await page.setViewportSize({ width: 1280, height: 800 });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await expect(page.getByTestId('program-editor')).toBeVisible();
  await expect(page.getByTestId('command-intro')).toBeHidden();
  await expect(page.getByTestId('campaign-prologue')).toBeHidden();
  await expect(panel).toHaveCSS('position', 'static');
  await expect(toggle).toBeHidden();

  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(panel).toHaveCSS('position', 'fixed');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  const topbarBounds = (await page.locator('.topbar').boundingBox())!;
  const initialPanelBounds = (await panel.boundingBox())!;
  expect(initialPanelBounds.y).toBe(12);
  expect(initialPanelBounds.y).toBeLessThan(topbarBounds.y + topbarBounds.height);
  const dragHandleBounds = (await page.getByTestId('workflow-drag-handle').boundingBox())!;
  await page.mouse.move(dragHandleBounds.x + dragHandleBounds.width / 2, dragHandleBounds.y + dragHandleBounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(dragHandleBounds.x + dragHandleBounds.width / 2 - 120, dragHandleBounds.y + dragHandleBounds.height / 2 + 160, { steps: 5 });
  await page.mouse.up();
  const panelBounds = (await panel.boundingBox())!;
  expect(panelBounds.x).toBeCloseTo(initialPanelBounds.x - 120, 0);
  expect(panelBounds.y).toBeCloseTo(initialPanelBounds.y + 160, 0);
  const togglePosition = (await toggle.boundingBox())!;
  expect(panelBounds.x).toBeGreaterThanOrEqual(0);
  expect(panelBounds.x + panelBounds.width).toBeLessThanOrEqual(1024);
  expect(panelBounds.y + panelBounds.height).toBeLessThanOrEqual(768);
  await toggle.click();
  await expect(content).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('workflow-title')).toBeVisible();
  await expect.poll(async () => (await panel.boundingBox())?.height ?? Infinity).toBeLessThanOrEqual(32);
  const minimizedTogglePosition = (await toggle.boundingBox())!;
  expect(minimizedTogglePosition.x + minimizedTogglePosition.width / 2).toBeCloseTo(togglePosition.x + togglePosition.width / 2, 0);
  await expect(page.getByTestId('office-stage')).toBeVisible();
  await toggle.click();
  await expect(content).toBeVisible();
  await expect(page.getByTestId('workflow-title')).toBeVisible();
  const restoredTogglePosition = (await toggle.boundingBox())!;
  expect(restoredTogglePosition.x).toBeCloseTo(togglePosition.x, 0);
  expect(restoredTogglePosition.y).toBeCloseTo(togglePosition.y, 0);

  await page.reload();
  await expect(panel).toHaveCSS('position', 'fixed');
  const reloadedPanelBounds = (await panel.boundingBox())!;
  expect(reloadedPanelBounds.x).toBeCloseTo(panelBounds.x, 0);
  expect(reloadedPanelBounds.y).toBeCloseTo(panelBounds.y, 0);
  await page.getByTestId('level-02-the-recurring-file').click();
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
  await expect(panel).toBeVisible();
  const nextLevelPanelBounds = (await panel.boundingBox())!;
  expect(nextLevelPanelBounds.x).toBeCloseTo(reloadedPanelBounds.x, 0);
  expect(nextLevelPanelBounds.y).toBeCloseTo(reloadedPanelBounds.y, 0);

  await page.setViewportSize({ width: 768, height: 900 });
  await expect(panel).toHaveCSS('position', 'fixed');
  const narrowTabletBounds = (await panel.boundingBox())!;
  expect(narrowTabletBounds.x).toBeGreaterThanOrEqual(0);
  expect(narrowTabletBounds.x + narrowTabletBounds.width).toBeLessThanOrEqual(768);
  expect(narrowTabletBounds.y + narrowTabletBounds.height).toBeLessThanOrEqual(900);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel).toHaveCSS('position', 'static');
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(content).toBeHidden();
  await expect(page.getByTestId('control-report')).toBeVisible();
});

test('points a newly appended zero jump at the next row', async ({ page }) => {
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  await page.getByTestId('level-08-the-zero-point').click();
  await page.getByTestId('command-input').click();

  await page.getByTestId('command-jumpZero').click();

  await expect(page.getByTestId('jump-arrow')).toHaveAttribute('data-target-line', '3');
});

test('points a negative jump at the row following its drop position', async ({ page }) => {
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  await page.getByTestId('level-11-adjustment-entries').click();
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();

  await page.getByTestId('command-jumpNegative').dragTo(page.getByTestId('program-row').last(), {
    targetPosition: { x: 8, y: 3 },
  });

  await expect(page.getByTestId('program-row').nth(1)).toHaveAttribute('data-op', 'jumpNegative');
  await expect(page.getByTestId('jump-arrow')).toHaveAttribute('data-target-line', '3');
});

test('targets the end after comments and appends commands behind the arrow', async ({ page }) => {
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  await page.getByTestId('command-jump').click();
  for (const text of ['one', 'two']) {
    await page.getByTestId('command-comment').click();
    await page.getByTestId('comment-dialog-textarea').fill(text);
    await page.getByTestId('save-comment').click();
  }
  const comments = page.getByTestId('comment-row');
  await expect(comments.last()).toHaveAttribute('data-row-position', '2');

  const handle = page.getByTestId('jump-handle');
  await handle.hover();
  const row = (await comments.last().boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(row.x + row.width / 2, row.y + row.height + 3);
  await page.mouse.up();
  const arrow = page.getByTestId('jump-arrow');
  await expect(arrow).toHaveAttribute('data-target-line', '4');
  await handle.press('ArrowUp');
  await handle.press('ArrowUp');
  await expect(arrow).toHaveAttribute('data-target-line', '2');
  await handle.press('ArrowDown');
  await handle.press('ArrowDown');
  await page.getByTestId('command-input').dragTo(page.getByTestId('program-drop-end'));
  await expect(page.getByTestId('program-row').last()).toHaveAttribute('data-row-position', '3');
  await expect(arrow).toHaveAttribute('data-target-line', '4');
  await page.getByTestId('program-undo').click();
  await expect(arrow).toHaveAttribute('data-target-line', '4');
  await page.reload();
  await expect(page.getByTestId('jump-arrow')).toHaveAttribute('data-target-line', '4');
});

test('drags a curved jump arrow to the edge before a command and saves its target', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  for (const op of ['input', 'output', 'jump']) await page.getByTestId(`command-${op}`).click();

  const rows = page.getByTestId('program-row');
  const arrow = page.getByTestId('jump-arrow');
  const arrowhead = page.getByTestId('jump-arrowhead');
  const handle = page.getByTestId('jump-handle');
  await expect(arrow).toHaveAttribute('data-target-line', '1');
  await expect(arrowhead).toBeVisible();
  expect((await arrowhead.boundingBox())?.height).toBeGreaterThanOrEqual(14);
  await handle.click();
  await expect(arrow).toHaveAttribute('data-target-line', '1');
  const initialPath = await arrow.getAttribute('d');
  const approach = initialPath?.match(/, (\d+) (\d+) L (\d+) (\d+)$/);
  expect(approach).not.toBeNull();
  expect(approach?.[2]).toBe(approach?.[4]);
  expect(Number(approach?.[1]) - Number(approach?.[3])).toBeGreaterThanOrEqual(20);
  const second = (await rows.nth(1).boundingBox())!;
  await handle.hover();
  await page.mouse.down();
  await page.mouse.move(second.x + second.width - 4, second.y + 1, { steps: 10 });
  await expect(page.getByTestId('jump-snap-edge')).toHaveAttribute('data-target-line', '2');
  await expect(arrow).not.toHaveAttribute('d', initialPath!);
  await expect(arrowhead).toHaveAttribute('data-target-line', '2');
  await page.mouse.up();
  await expect(arrow).toHaveAttribute('data-target-line', '2');

  const first = (await rows.first().boundingBox())!;
  await arrowhead.hover({ timeout: 2_000 });
  await page.mouse.down();
  await page.mouse.move(first.x + first.width - 4, first.y + 1, { steps: 10 });
  await expect(page.getByTestId('jump-snap-edge')).toHaveAttribute('data-target-line', '1');
  await page.mouse.up();
  await expect(arrow).toHaveAttribute('data-target-line', '1');
  await page.getByTestId('program-undo').click();
  await expect(arrow).toHaveAttribute('data-target-line', '2');

  await rows.nth(1).getByTestId('instruction-handle').press('ArrowUp');
  await expect(arrow).toHaveAttribute('data-target-line', '3');
  await expect(rows.first()).toHaveAttribute('data-op', 'output');
  await page.reload();
  await expect(arrow).toHaveAttribute('data-target-line', '3');
  await page.getByTestId('program-undo').click();
  await expect(arrow).toHaveAttribute('data-target-line', '2');
  await expect(rows.first()).toHaveAttribute('data-op', 'input');
});

for (const width of [1024, 1440, 390]) {
  test(`scrolls a long workflow while holding a jump at either edge at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 660 });
    await seedProgress(page, '01-the-intake-switch');
    await page.goto('/');
    await page.getByTestId('level-02-the-recurring-file').click();
    await page.getByTestId('control-report-toggle').click();
    await page.getByTestId('officezero-program-source').fill('JUMP a\na:\n' + 'INPUT\nOUTPUT\n'.repeat(20));
    await page.getByTestId('officezero-program-apply').click();
    await page.getByTestId('control-report-toggle').click();
    const panel = page.getByTestId('workflow-panel');
    const arrow = page.getByTestId('jump-arrow');
    const snap = page.getByTestId('jump-snap-edge');
    await expect(arrow).toHaveAttribute('data-target-line', '2');
    await panel.evaluate(element => element.scrollTop = 0);
    await page.getByTestId('jump-handle').hover();
    const bounds = (await panel.boundingBox())!;
    const x = bounds.x + bounds.width - 50;
    const bottom = Math.min(page.viewportSize()!.height, bounds.y + bounds.height) - 8;
    await page.mouse.down();
    await page.mouse.move(x, bottom);
    await expect(snap).toHaveAttribute('data-target-line', '42');
    await page.mouse.up();
    await expect(arrow).toHaveAttribute('data-target-line', '42');

    await page.getByTestId('jump-arrowhead').hover();
    await page.mouse.down();
    const top = Math.max(0, (await panel.boundingBox())!.y);
    await page.mouse.move(x, top + 8);
    await expect(snap).toHaveAttribute('data-target-line', '1');
    await page.mouse.up();
    await expect(arrow).toHaveAttribute('data-target-line', '1');
    await expect(page.getByTestId('program-row').first()).toBeInViewport();
  });
}

test('gives new jumps distinct labels and colors even when they share a target', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  await page.getByTestId('level-02-the-recurring-file').click();
  await page.getByTestId('command-input').click();
  for (let index = 0; index < 3; index += 1) await page.getByTestId('command-jump').click();

  const handles = page.getByTestId('jump-handle');
  const arrows = page.getByTestId('jump-arrow');
  const arrowheads = page.getByTestId('jump-arrowhead');
  const colors: string[] = [];
  await expect(handles).toHaveCount(3);
  for (const [index, label] of ['a', 'b', 'c'].entries()) {
    await expect(handles.nth(index)).toHaveAttribute('data-jump-label', label);
    await expect(arrows.nth(index)).toHaveAttribute('data-target-line', '1');
    const color = await handles.nth(index).evaluate((element) => getComputedStyle(element).color);
    await expect(arrows.nth(index)).toHaveCSS('stroke', color);
    await expect(arrowheads.nth(index)).toHaveCSS('fill', color);
    colors.push(color);
  }
  expect(new Set(colors).size).toBe(3);
  const top = (await arrowheads.nth(0).boundingBox())!;
  const middle = (await arrowheads.nth(1).boundingBox())!;
  const bottom = (await arrowheads.nth(2).boundingBox())!;
  expect(middle.y - top.y).toBeGreaterThanOrEqual(8);
  expect(bottom.y - middle.y).toBeGreaterThanOrEqual(8);
  const secondRow = (await page.getByTestId('program-row').nth(1).boundingBox())!;
  await page.mouse.move(middle.x + middle.width / 2, middle.y + middle.height / 2);
  await page.mouse.down();
  await page.mouse.move(secondRow.x + secondRow.width - 4, secondRow.y + 1, { steps: 10 });
  await page.mouse.up();
  await expect(arrows.nth(0)).toHaveAttribute('data-target-line', '1');
  await expect(arrows.nth(1)).toHaveAttribute('data-target-line', '2');
  await expect(arrows.nth(2)).toHaveAttribute('data-target-line', '1');

  await page.getByTestId('program-row').nth(3).getByTestId('instruction-handle').press('ArrowUp');
  await expect(handles.nth(1)).toHaveAttribute('data-jump-label', 'c');
  await expect(handles.nth(1)).toHaveCSS('color', colors[2]);
  await page.reload();
  await expect(handles.nth(1)).toHaveAttribute('data-jump-label', 'c');
  await expect(arrows.nth(1)).toHaveCSS('stroke', colors[2]);
});
