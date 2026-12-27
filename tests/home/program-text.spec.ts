import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { disableSolutionAutoload, expectOrder, openWorkspace } from './helpers';

test('copies the applied Office Zero program with comments to the clipboard', { tag: '@sequential' }, async ({ context, page }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openWorkspace(page);
  const copy = page.getByTestId('copy-program');
  await expect(copy).toBeDisabled();

  await page.getByTestId('control-report-toggle').click();
  const source = page.getByTestId('officezero-program-source');
  await source.fill('COMMENT Dispatch\nINPUT\nOUTPUT');
  await page.getByTestId('officezero-program-apply').click();
  const exported = '-- OFFICE ZERO | WORKFLOW FILE --\n\n    COMMENT Dispatch\n    INPUT\n    OUTPUT\n';
  await expect(source).toHaveValue(exported);
  await source.fill('OUTPUT');

  await copy.click();

  await expect(page.getByTestId('copy-program-status')).toHaveAttribute('data-message-id', 'programCopied');
  await expect.poll(async () => {
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    return copied.replace(/\r\n/g, '\n');
  }).toBe(exported);
  await expect(source).toHaveValue('OUTPUT');
});

test('edits, imports and exports Office Zero program text through the expandable report', async ({ page }) => {
  await openWorkspace(page);
  await page.getByTestId('command-input').click();
  const rows = page.getByTestId('program-row');
  const source = page.getByTestId('officezero-program-source');
  const openReport = page.getByTestId('control-report-toggle');
  await expect(source).toBeHidden();
  await openReport.click();
  await expect(page.getByTestId('report-input-values')).toHaveAttribute('data-values', /^\[-?\d+,-?\d+,-?\d+\]$/);
  await expect(page.getByTestId('report-expected-values')).toHaveAttribute('data-values',
    (await page.getByTestId('report-input-values').getAttribute('data-values'))!);
  await expect(source).toHaveValue(/INPUT/);

  await source.fill('INPUT\nJUMP nowhere');
  await page.getByTestId('officezero-program-apply').click();
  await expect(page.getByTestId('officezero-program-source-error')).toHaveAttribute('data-error-code', 'unavailable-command');
  await expect(page.getByTestId('officezero-program-source-error')).toHaveAttribute('data-line', '2');
  await expectOrder(rows, 'input');
  await expect(page.getByTestId('officezero-program-export')).toBeDisabled();

  await source.fill('INPUT\nOUTPUT');
  await page.getByTestId('officezero-program-apply').click();
  await expectOrder(rows, 'input', 'output');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('officezero-program-export').click(),
  ]);
  expect(download.suggestedFilename()).toBe('office-zero-01-the-intake-switch.txt');
  expect(await readFile(await download.path(), 'utf8')).toBe('-- OFFICE ZERO | WORKFLOW FILE --\n\n    INPUT\n    OUTPUT\n');

  await page.getByTestId('officezero-program-file').setInputFiles({
    name: 'workflow.txt', mimeType: 'text/plain',
    buffer: Buffer.from('-- HUMAN RESOURCE MACHINE PROGRAM --\r\n\r\nINBOX\r\nOUTBOX\r\nINBOX\r\n'),
  });
  await expect(source).toHaveValue('-- HUMAN RESOURCE MACHINE PROGRAM --\n\nINBOX\nOUTBOX\nINBOX\n');
  await page.getByTestId('officezero-program-apply').click();
  await expect(page.getByTestId('officezero-program-source-error')).toHaveAttribute('data-error-code', 'unknown-command');
  await expect(page.getByTestId('officezero-program-source-error')).toHaveAttribute('data-line', '3');
  await expectOrder(rows, 'input', 'output');

  await page.getByTestId('officezero-program-file').setInputFiles({
    name: 'workflow.txt', mimeType: 'text/plain',
    buffer: Buffer.from('-- OFFICE ZERO | WORKFLOW FILE --\r\n\r\nINPUT\r\nOUTPUT\r\nINPUT\r\n'),
  });
  await page.getByTestId('officezero-program-apply').click();
  await expectOrder(rows, 'input', 'output', 'input');
  await expect(source).toHaveValue('-- OFFICE ZERO | WORKFLOW FILE --\n\n    INPUT\n    OUTPUT\n    INPUT\n');
  await page.getByTestId('program-undo').click();
  await expectOrder(rows, 'input', 'output');
});

test('moves a jump above a comment while keeping its target on INPUT', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  await page.getByTestId('level-08-the-zero-point').click();
  const report = page.getByTestId('control-report-toggle');
  const source = page.getByTestId('officezero-program-source');
  await report.click();
  await source.fill('a:\nINPUT\nCOMMENT ready\nJUMP ZERO a');
  await page.getByTestId('officezero-program-apply').click();
  await report.click();
  const comment = page.getByTestId('comment-row');
  const jump = page.getByTestId('program-row').last();
  const handle = jump.getByTestId('instruction-handle');
  const arrow = page.getByTestId('jump-arrow');
  await expect(comment).toHaveAttribute('data-row-position', '1');
  // Keep the drop target clear of the sticky command palette after closing the report.
  await comment.evaluate((row) => row.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await handle.hover();
  // Capture the drop point before the preview shifts the comment down.
  const target = (await comment.boundingBox())!;
  const x = target.x + target.width / 2;
  const y = target.y + target.height / 4;
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.move(x + 1, y);
  const preview = page.getByTestId('drop-preview');
  await expect(preview).toHaveAttribute('data-op', 'jumpZero');
  await expect(preview).toHaveAttribute('data-line', '2');
  await page.mouse.up();
  await expect(jump).toHaveAttribute('data-row-position', '1');
  await expect(comment).toHaveAttribute('data-row-position', '2');
  await expect(arrow).toHaveAttribute('data-target-line', '1');
  await report.click();
  await expect(source).toHaveValue(/INPUT\n    JUMP ZERO a\n    COMMENT ready\n/);
  await report.click();
  await page.getByTestId('program-undo').click();
  await expect(comment).toHaveAttribute('data-row-position', '1');
  await page.getByTestId('program-redo').click();
  await expect(comment).toHaveAttribute('data-row-position', '2');
  await handle.press('ArrowDown');
  await expect(comment).toHaveAttribute('data-row-position', '1');
  await expect(arrow).toHaveAttribute('data-target-line', '1');
});

test('inserts iterate before out and keeps both comments at the jump target', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  await page.getByTestId('level-16-discrepancy-log').click();
  const report = page.getByTestId('control-report-toggle');
  const source = page.getByTestId('officezero-program-source');
  await report.click();
  await source.fill([
    'b:', 'INPUT', 'STORE 0', 'INPUT', 'STORE 1', 'LOAD 0', 'JUMP ZERO a',
    'a:', 'COMMENT out', 'LOAD 1', 'OUTPUT', 'JUMP b', 'COMMENT iterate',
  ].join('\n'));
  await page.getByTestId('officezero-program-apply').click();
  await expect(page.getByTestId('officezero-program-source-error')).toHaveCount(0);
  await report.click();
  const comments = page.getByTestId('comment-row');
  await expect(comments).toHaveCount(2);
  await comments.last().dragTo(comments.first(), { targetPosition: { x: 8, y: 3 } });
  await expect(page.getByTestId('comment-display')).toHaveText(['iterate', 'out']);
  await expect(comments.first()).toHaveAttribute('data-row-position', '6');
  await expect(comments.last()).toHaveAttribute('data-row-position', '7');
  await expect(page.getByTestId('jump-arrow').first()).toHaveAttribute('data-target-line', '7');
  await page.getByTestId('program-undo').click();
  await expect(comments.last()).toHaveAttribute('data-row-position', '10');
  await page.getByTestId('program-redo').click();
  await report.click();
  await expect(source).toHaveValue(/a:\n    COMMENT iterate\n    COMMENT out\n    LOAD 1/);
});

test('drops a command after the last comment when released at its center', async ({ page }) => {
  await openWorkspace(page);
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-comment').click();
  await page.getByTestId('comment-dialog-textarea').fill('tail');
  await page.getByTestId('save-comment').click();

  await page.getByTestId('command-output').dragTo(page.getByTestId('comment-row'));

  await expect(page.getByTestId('comment-row')).toHaveAttribute('data-row-position', '1');
  await expect(page.getByTestId('program-row').last()).toHaveAttribute('data-row-position', '2');
});

test('appends commands after a trailing comment and respects explicit drop positions', async ({ page }) => {
  await openWorkspace(page);
  const comment = page.getByTestId('comment-row');
  await page.getByTestId('command-comment').click();
  await page.getByTestId('comment-dialog-textarea').fill('Start');
  await page.getByTestId('save-comment').click();
  await page.getByTestId('command-input').click();
  await expect(comment).toHaveAttribute('data-row-position', '0');
  await page.getByTestId('program-undo').click();
  await expect(page.getByTestId('program-row')).toHaveCount(0);
  await page.getByTestId('program-redo').click();
  await page.getByTestId('command-comment').click();
  await page.getByTestId('comment-dialog-textarea').fill('Ende');
  await page.getByTestId('save-comment').click();
  const output = page.getByTestId('command-output');
  await output.dragTo(comment.last(), { targetPosition: { x: 8, y: 2 } });
  await expect(comment.last()).toHaveAttribute('data-row-position', '3');
  await output.dragTo(page.getByTestId('program-drop-end'));
  await expect(comment.last()).toHaveAttribute('data-row-position', '3');
  await page.getByTestId('control-report-toggle').click();
  await expect(page.getByTestId('officezero-program-source')).toHaveValue(/COMMENT Start\n    INPUT\n    OUTPUT\n    COMMENT Ende\n    OUTPUT/);
});

test('adds draggable comment rows and saves edits explicitly', async ({ page }) => {
  await openWorkspace(page);
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();
  const rows = page.getByTestId('program-row');
  await expect(rows).toHaveCount(2);

  await page.getByTestId('command-comment').click();
  const dialog = page.getByTestId('comment-dialog');
  const comment = page.getByTestId('comment-dialog-textarea');
  const save = page.getByTestId('save-comment');
  await expect(page.getByTestId('comment-character-count')).toHaveText('0/20');
  await expect(comment).toHaveValue('');
  await expect(save).toBeDisabled();
  await comment.fill('   ');
  await expect(save).toBeDisabled();
  await comment.fill('123456789012345');
  await expect(page.getByTestId('comment-character-count')).toHaveText('15/20');
  await comment.fill('123456789012345678901');
  await expect(comment).toHaveValue('12345678901234567890');
  await expect(page.getByTestId('comment-character-count')).toHaveText('20/20');
  await comment.fill('Paket prüfen');
  await save.press('Enter');
  await expect(dialog).toBeHidden();
  const commentRow = page.getByTestId('comment-row');
  await expect(commentRow).toHaveCount(1);
  await expect(commentRow).toContainText('Paket prüfen');
  await expect(rows).toHaveCount(2);
  await commentRow.dragTo(rows.nth(1), { targetPosition: { x: 8, y: 5 } });
  await expect(page.getByTestId('program-list').locator('[data-testid="comment-row"]')).toHaveCount(1);
  await expect(commentRow).toHaveAttribute('data-row-position', '1');
  await expect.poll(() => page.getByTestId('program-list').locator('.program-line').evaluateAll((lines) => lines.map((line) => (
    line.getAttribute('data-testid') === 'comment-row' ? 'comment' : line.getAttribute('data-op')
  )))).toEqual(['input', 'comment', 'output']);

  await page.getByTestId('control-report-toggle').click();
  await expect(page.getByTestId('officezero-program-source')).toHaveValue(/INPUT\n    COMMENT Paket prüfen\n    OUTPUT/);
  await expect(page.getByTestId('officezero-program-source')).not.toHaveValue(/DEFINE COMMENT/);

  await page.getByTestId('program-undo').click();
  await expect(commentRow).toContainText('Paket prüfen');
  await page.getByTestId('program-undo').click();
  await expect(rows).toHaveCount(2);
  await expect(commentRow).toHaveCount(0);
  await page.getByTestId('program-redo').click();
  await page.getByTestId('program-redo').click();
  await expect(commentRow).toContainText('Paket prüfen');
  await expect(rows).toHaveCount(2);
  await commentRow.getByTestId('comment-display').click();
  await expect(comment).toHaveValue('Paket prüfen');
  await comment.fill(' ');
  await expect(save).toBeDisabled();
  await comment.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(commentRow).toContainText('Paket prüfen');
  await commentRow.getByTestId('comment-display').click();
  await comment.fill('12345678901234567890');
  await save.click();
  await expect(dialog).toBeHidden();
  await expect(commentRow).toContainText('12345678901234567890');
  await page.reload();
  await expect(page.getByTestId('comment-row')).toContainText('12345678901234567890');
  await page.getByTestId('comment-row').getByTestId('remove-comment-row').click();
  await expect(page.getByTestId('comment-row')).toHaveCount(0);
  await expect(rows).toHaveCount(2);
  await page.getByTestId('program-undo').click();
  await expect(page.getByTestId('comment-row')).toContainText('12345678901234567890');
});
