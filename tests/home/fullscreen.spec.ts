import { expect, test } from './fixtures';

test('enters and exits fullscreen from the header', async ({ page }) => {
  await page.goto('/?debug=1');
  const toggle = page.getByTestId('toggle-fullscreen');
  const isFullscreen = () => page.evaluate(() => document.fullscreenElement === document.documentElement);

  await toggle.click();
  await expect.poll(isFullscreen).toBe(true);

  await toggle.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
});
