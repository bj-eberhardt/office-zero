import translationExpectations from '../fixtures/translation-expectations.json' with { type: 'json' };
import { expect, test } from './fixtures';
import { disableSolutionAutoload } from './helpers';
import { seedProfile } from './profileStorage';

test('switches the level title, rail entry and local archive hint to English', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug=1');
  await disableSolutionAutoload(page);
  const archive = page.getByTestId('level-04-the-interim-archive');
  await archive.click();
  const mission = page.getByTestId('current-mission');
  await expect(mission).toHaveText(translationExpectations.de.archiveTitle);
  await page.getByTestId('command-load').click();
  await page.getByTestId('run-program').click();
  const dialog = page.getByTestId('failure-dialog');
  const hint = dialog.getByTestId('failure-hint');
  await expect(dialog.getByTestId('use-test-data')).toHaveCount(0);
  await expect(hint).toHaveAttribute('data-message-id', 'levels.archive.storeBeforeLoad');
  await expect(dialog.getByTestId('failure-reason')).toHaveText(translationExpectations.de.emptyMemory);
  await expect(hint).toHaveText(translationExpectations.de.archiveHint);
  await dialog.getByTestId('close-failure-dialog').click();

  await page.getByTestId('toggle-language').click();
  await expect(mission).toHaveText(translationExpectations.en.archiveTitle);
  await expect(archive).toContainText(translationExpectations.en.archiveTitle);
  await page.getByTestId('reset-program').click();
  await page.getByTestId('run-program').click();
  await expect(hint).toHaveAttribute('data-message-id', 'levels.archive.storeBeforeLoad');
  await expect(dialog.getByTestId('failure-reason')).toHaveText(translationExpectations.en.emptyMemory);
  await expect(hint).toHaveText(translationExpectations.en.archiveHint);
});

for (const language of ['de', 'en'] as const) {
  test(`reports the longer failing test in ${language}${language === 'de' ? ' and preserves the round' : ''}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProfile(page, { completed: ['01-the-intake-switch'], preferences: { language } });
    await page.goto('/');
    await expect(page.getByTestId('app')).toHaveAttribute('lang', language);
    await page.getByTestId('level-02-the-recurring-file').click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
    const stage = page.getByTestId('office-stage');
    const initial = await stage.getAttribute('data-input-packages');
    const packages: number[] = JSON.parse(initial ?? '[]');
    expect(packages).toHaveLength(3);
    expect(new Set(packages).size).toBe(3);
    for (let index = 0; index < 3; index += 1) {
      await page.getByTestId('command-input').click();
      await page.getByTestId('command-output').click();
    }
    await page.getByTestId('run-program').click();
    const dialog = page.getByTestId('failure-dialog');
    await expect(dialog.getByTestId('failure-reason')).toContainText(language === 'de'
      ? 'Dein Programm löst die sichtbare Runde'
      : 'Your program solves the visible round');
    await expect(dialog.getByTestId('failure-hint')).toContainText(language === 'de'
      ? 'Nutze JUMP, um den Ablauf zu wiederholen'
      : 'Use JUMP to repeat the workflow');
    const useTest = dialog.getByTestId('use-test-data');
    await expect(useTest).toHaveText(language === 'de' ? 'Nutze diese Testdaten' : 'Use this test data');
    if (language === 'en') {
      await useTest.click();
      await expect(dialog).toBeHidden();
      await expect(page.getByTestId('run-program')).toBeFocused();
      await expect(page.getByTestId('program-row')).toHaveCount(6);
      await expect(stage).toHaveAttribute('data-output-count', '0');
      await expect.poll(async () => JSON.parse(await stage.getAttribute('data-input-packages') ?? '[]')).toHaveLength(4);
      const adopted = await stage.getAttribute('data-input-packages');
      await expect(page.getByTestId('report-input-values')).toHaveAttribute('data-values', adopted!);
      await expect(page.getByTestId('report-expected-values')).toHaveAttribute('data-values', adopted!);
      await page.getByTestId('step-program').click();
      await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(JSON.parse(adopted!)[0]));
      await page.getByTestId('reset-program').click();
      await expect(stage).toHaveAttribute('data-input-packages', adopted!);
      await page.getByTestId('run-program').click();
      await expect(dialog).toHaveAttribute('data-test-scope', 'visible');
      await expect(dialog).toHaveAttribute('data-visible-input-count', '4');
      await expect(useTest).toHaveCount(0);
      await dialog.getByTestId('close-failure-dialog').click();
      await page.getByTestId('new-packages').click();
      await expect.poll(async () => JSON.parse(await stage.getAttribute('data-input-packages') ?? '[]')).toHaveLength(3);
      return;
    }

    await expect(dialog).toHaveAttribute('data-test-scope', 'hidden');
    await expect(dialog).toHaveAttribute('data-error-code', 'program-ended-early');
    await expect(dialog).toHaveAttribute('data-visible-input-count', '3');
    await expect(dialog.getByTestId('failure-reason')).toHaveAttribute('data-message-id', 'feedback.variableInputLength');
    await expect(dialog.getByTestId('failure-context')).toHaveAttribute('data-example-lengths', '[1,2,3,4]');
    await expect(dialog.getByTestId('failure-detail')).toHaveAttribute('data-input-count', '4');
    await expect(dialog.getByTestId('failure-detail')).toHaveAttribute('data-processed-count', '3');
    await expect(dialog.getByTestId('failure-hint')).toHaveAttribute('data-message-id', 'levels.loop.repeatUntilEmpty');
    await dialog.getByTestId('close-failure-dialog').click();
    await page.getByTestId('playback-timeline').press('Home');
    await page.getByTestId('playback-timeline').press('End');
    await expect(dialog).toBeHidden();
    await page.getByTestId('reset-program').click();
    await expect(stage).toHaveAttribute('data-input-packages', initial!);
    await page.getByTestId('new-packages').click();
    await expect(stage).not.toHaveAttribute('data-input-packages', initial!);
    await expect(page.getByTestId('program-row')).toHaveCount(6);
    await page.reload();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '02-the-recurring-file');
    await expect(page.getByTestId('program-row')).toHaveCount(6);
  });
}
