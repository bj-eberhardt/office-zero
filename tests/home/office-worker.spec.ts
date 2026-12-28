import { expect, test } from './fixtures';
import { applyReference, openWorkspace, seedProgress } from './helpers';
import { overwritePreference, readProfiles } from './profileStorage';

test('switches the office worker and keeps the choice across departments and reloads', async ({ page }) => {
  await seedProgress(page, '01-the-intake-switch', '03-stamp-order');
  await page.goto('/');
  const worker = page.getByTestId('office-worker');
  await expect(worker).toHaveAttribute('data-variant', 'male');
  await expect(worker).toHaveAttribute('data-environment', 'mailroom');

  await worker.click();
  await expect(worker).toHaveAttribute('data-variant', 'female');
  await expect(worker).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('level-04-the-interim-archive').click();
  await expect(worker).toHaveAttribute('data-environment', 'archive');
  await expect(worker).toHaveAttribute('data-variant', 'female');
  await page.reload();
  await expect(worker).toHaveAttribute('data-environment', 'archive');
  await expect(worker).toHaveAttribute('data-variant', 'female');

  await worker.press('Enter');
  await expect(worker).toBeFocused();
  await expect(worker).toHaveAttribute('data-variant', 'male');
  await worker.press('Space');
  await expect(worker).toHaveAttribute('data-variant', 'female');
  await worker.press('Space');
  await expect(worker).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(worker).toHaveAttribute('data-variant', 'male');

  await overwritePreference(page, 'workerVariant', 'invalid');
  await page.reload();
  await expect(worker).toHaveAttribute('data-variant', 'male');
});

test('shows the worker appearance hint once and remembers it after reload', async ({ page }) => {
  await seedProgress(page, '01-the-intake-switch');
  await page.goto('/');
  const hint = page.getByTestId('worker-hint');
  const worker = page.getByTestId('office-worker');

  await expect(hint).toBeVisible();
  await expect(hint).toHaveText('Klick mich an, um mein Aussehen zu ändern.');
  await expect(worker).toHaveAttribute('aria-describedby', 'worker-hint');
  await expect.poll(async () => (await readProfiles(page))[0].preferences.workerHintSeen).toBe(true);

  await worker.click();
  await expect(worker).toHaveAttribute('data-variant', 'female');
  await expect(hint).toHaveCount(0);
  await page.reload();
  await expect(worker).toBeVisible();
  await expect(page.getByTestId('worker-hint')).toHaveCount(0);
});

test('toggles the worker hint in debug and shows it again after reload', async ({ page }) => {
  const hintSeen = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('office-zero-debug-preferences') ?? '{}').workerHintSeen);
  await page.goto('/?debug=1');
  await expect(page.getByTestId('command-intro')).toBeHidden();
  await expect(page.getByTestId('worker-hint')).toBeVisible();
  await expect.poll(hintSeen).toBe(true);

  await page.getByTestId('debug-mode').click();
  const flag = page.getByTestId('debug-worker-hint');
  await expect(flag).toHaveAttribute('aria-pressed', 'true');
  await expect(flag).toHaveText('Figurwechsel: gezeigt');
  await flag.click();
  await expect(flag).toHaveAttribute('aria-pressed', 'false');
  await expect(flag).toHaveText('Figurwechsel: ungezeigt');
  await expect.poll(hintSeen).toBe(false);
  await flag.click();
  await expect(flag).toHaveAttribute('aria-pressed', 'true');
  await expect(flag).toHaveText('Figurwechsel: gezeigt');
  await expect.poll(hintSeen).toBe(true);

  await flag.click();
  await expect(flag).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(hintSeen).toBe(false);

  await page.reload();
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
  await expect(page.getByTestId('worker-hint')).toBeVisible();
  await expect.poll(hintSeen).toBe(true);
});

test('switches the worker in place while holding a package', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openWorkspace(page);
  await applyReference(page, '01-the-intake-switch');
  const worker = page.getByTestId('office-worker');
  const stage = page.getByTestId('office-stage');
  const timeline = page.getByTestId('playback-timeline');
  const workerPosition = () => worker.evaluate((element) => {
    const stage = element.closest('[data-testid="office-stage"]')!.getBoundingClientRect();
    const worker = element.getBoundingClientRect();
    return { x: worker.x - stage.x, y: worker.y - stage.y };
  });
  // Subtracting viewport coordinates can introduce subpixel rounding after scrolling.
  const nearPosition = ({ x, y }: { x: number; y: number }) => ({
    x: expect.closeTo(x, 2),
    y: expect.closeTo(y, 2),
  });
  await expect(worker).toBeVisible();
  const initialPosition = await workerPosition();

  await page.getByTestId('step-program').click();
  const [firstPackage] = JSON.parse((await stage.getAttribute('data-input-packages'))!);
  await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(firstPackage));
  await expect(page.getByTestId('step-program')).toBeEnabled();
  await expect.poll(async () => (await workerPosition()).x).toBeLessThan(initialPosition.x);
  const pickupPosition = await workerPosition();
  await worker.click();

  await expect(worker).toHaveAttribute('data-variant', 'female');
  expect(await workerPosition()).toEqual(nearPosition(pickupPosition));
  await expect(stage).toHaveAttribute('data-held-value', JSON.stringify(firstPackage));
  await expect(timeline).toHaveValue('1');
  await timeline.press('Home');
  await expect.poll(workerPosition).toEqual(nearPosition(initialPosition));
  await timeline.press('ArrowRight');
  await expect.poll(workerPosition).toEqual(nearPosition(pickupPosition));
  await expect(worker).toHaveAttribute('data-variant', 'female');
});

test.describe('office worker on touch', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test('changes the worker by tapping it and restores the choice', async ({ page }) => {
    await openWorkspace(page);
    const worker = page.getByTestId('office-worker');
    await expect(worker).toHaveAttribute('data-variant', 'male');

    await worker.tap();
    await expect(worker).toHaveAttribute('data-variant', 'female');
    await page.reload();
    await expect(worker).toHaveAttribute('data-variant', 'female');
  });
});
