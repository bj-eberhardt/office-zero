import { expect, test } from './fixtures';
import { applyReference, openWorkspace } from './helpers';
import { seedProfile } from './profileStorage';

test('traps focus in a failure and returns it after Escape or Close', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await page.getByTestId('command-output').click();
  const run = page.getByTestId('run-program');
  const failure = page.getByTestId('failure-dialog');
  const close = failure.getByTestId('close-failure-dialog');

  await run.press('Enter');
  await expect(failure.getByTestId('result-title')).toBeFocused();
  for (const key of ['Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect(close).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(failure).toBeHidden();
  await expect(run).toBeFocused();

  await run.press('Enter');
  await close.press('Enter');
  await expect(failure).toBeHidden();
  await expect(run).toBeFocused();
});

test('traps focus in a success and restores Run after the final Step', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const step = page.getByTestId('step-program');
  for (let index = 0; index < 6; index += 1) await step.click();

  const success = page.getByTestId('success-dialog');
  await expect(success.getByTestId('result-title')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(success.getByTestId('next-level')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(success.getByTestId('close-success-dialog')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(success.getByTestId('speed-test-toggle')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(success.getByTestId('speed-test-case').first()).toBeVisible();
  await page.keyboard.press('Shift+Tab');
  await expect(success.getByTestId('close-success-dialog')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(success.getByTestId('next-level')).toBeFocused();

  await page.mouse.click(1, 1);
  await expect(success).toBeHidden();
  await expect(step).toBeDisabled();
  await expect(page.getByTestId('run-program')).toBeFocused();
});

test('cancels empty and changed comments and restores an enabled editor control', async ({ page }) => {
  await openWorkspace(page);
  const add = page.getByTestId('command-comment');
  const dialog = page.getByTestId('comment-dialog');
  const draft = dialog.getByTestId('comment-dialog-textarea');
  const cancel = dialog.getByTestId('cancel-comment');
  const undo = page.getByTestId('program-undo');
  const redo = page.getByTestId('program-redo');
  const row = page.getByTestId('comment-row');
  const edit = row.getByTestId('comment-display');

  await add.click();
  await expect(draft).toBeFocused();
  await expect(dialog.getByTestId('delete-comment')).toBeHidden();
  await expect(dialog.getByTestId('save-comment')).toBeDisabled();
  await page.keyboard.press('Shift+Tab');
  await expect(cancel).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(draft).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  await expect(row).toHaveCount(0);
  await expect(undo).toBeDisabled();

  await add.press('Enter');
  await draft.fill('Original');
  await dialog.getByTestId('save-comment').press('Enter');
  await expect(add).toBeDisabled();
  await expect(edit).toBeFocused();

  await edit.press('Enter');
  await draft.fill('Changed');
  await cancel.press('Enter');
  await expect(edit).toBeFocused();
  await expect(edit).toHaveText('Original');
  await undo.click();
  await expect(row).toHaveCount(0);

  await add.press('Enter');
  await draft.fill('Discard me');
  await page.keyboard.press('Escape');
  await expect(redo).toBeEnabled();
  await redo.click();
  await edit.press('Enter');
  await dialog.getByTestId('delete-comment').press('Enter');
  await expect(row).toHaveCount(0);
  await expect(add).toBeFocused();
  await undo.click();
  await expect(edit).toHaveText('Original');
});

for (const action of ['saving a comment', 'deleting a comment', 'closing the guide'] as const) {
  test(`presents a finished run after ${action}`, { tag: '@sequential' }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await seedProfile(page, { preferences: { playbackSpeed: 2 } });
    await page.goto('/');
    await applyReference(page, '01-the-intake-switch');
    const run = page.getByTestId('run-program');
    const result = page.getByTestId('success-dialog');
    const add = page.getByTestId('command-comment');
    const draft = page.getByTestId('comment-dialog-textarea');
    const save = page.getByTestId('save-comment');
    const edit = page.getByTestId('comment-display');

    if (action === 'deleting a comment') {
      await add.click();
      await draft.fill('Remove this');
      await save.click();
    }

    await run.click();
    if (action === 'saving a comment') {
      await add.click();
      await draft.fill('Keep this');
      await expect(run).toHaveAttribute('data-action', 'run', { timeout: 15_000 });
      await expect(draft).toBeFocused();
      await expect(result).toBeHidden();
      await save.press('Enter');
      await expect(edit).toHaveText('Keep this');
    } else if (action === 'deleting a comment') {
      await edit.click();
      await expect(run).toHaveAttribute('data-action', 'run', { timeout: 15_000 });
      await expect(draft).toBeFocused();
      await expect(result).toBeHidden();
      await page.getByTestId('delete-comment').press('Enter');
      await expect(edit).toHaveCount(0);
    } else {
      await page.getByTestId('open-command-guide').click();
      await expect(run).toHaveAttribute('data-action', 'run', { timeout: 15_000 });
      await expect(page.getByTestId('close-command-guide')).toBeFocused();
      await expect(result).toBeHidden();
      await page.keyboard.press('Escape');
    }

    await expect(result.getByTestId('result-title')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(result).toBeHidden();
    await expect(run).toBeFocused();
  });
}

test.describe('result continuation', () => {
  test.use({ dismissStory: false, dismissCommandIntro: false });

  test('hands focus from success to story, command intro, and the next mission', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByTestId('close-command-intro').click();
    await applyReference(page, '01-the-intake-switch');
    const run = page.getByTestId('run-program');
    const next = page.getByTestId('next-level');
    const skip = page.getByTestId('story-skip');

    await run.click();
    await next.press('Enter');
    await expect(page.getByTestId('story-title')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(run).toBeFocused();

    await run.press('Enter');
    await next.press('Enter');
    await skip.press('Enter');
    const intro = page.getByTestId('close-command-intro');
    await expect(intro).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
    await expect(page.getByTestId('current-mission')).toBeFocused();
  });

  test('focuses the next mission directly when its story and intro are already seen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProfile(page, {
      completed: ['01-the-intake-switch', '02-the-recurring-file'],
      selectedLevelId: '01-the-intake-switch',
      seenScenes: ['01-the-intake-switch'],
    });
    await page.goto('/');
    await applyReference(page, '01-the-intake-switch');

    await page.getByTestId('run-program').click();
    await page.getByTestId('next-level').press('Enter');
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
    await expect(page.getByTestId('current-mission')).toBeFocused();
  });
});
