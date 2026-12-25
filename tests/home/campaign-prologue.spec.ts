import { expect, test } from './fixtures';
import { expectOrder } from './helpers';
import { readProfiles } from './profileStorage';

test.describe('campaign prologue', () => {
  test.use({ dismissPrologue: false, dismissCommandIntro: false });

  test('opens before the first commands and stays available in the rail', async ({ page }) => {
    // The virtual clock advances reading time independently of Web Audio.
    await page.addInitScript(() => Object.defineProperty(window, 'AudioContext', { value: undefined }));
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(60_000);
    await page.goto('/');
    const prologue = page.getByTestId('campaign-prologue');
    const commands = page.getByTestId('command-intro');
    await expect(prologue).toBeVisible();
    const action = prologue.getByTestId('prologue-action');
    await expect(action).toHaveAttribute('data-message-id', 'storySkip');
    await expect(prologue.getByTestId('prologue-opening')).toBeVisible();
    await expect(prologue.getByTestId('story-stage')).toHaveAttribute('data-phase', 'hall');
    await expect(prologue.getByTestId('story-hall-sign')).toHaveText('Office Zero');
    await expect(prologue.getByTestId('story-line')).toHaveCount(0);
    await expect(commands).toBeHidden();
    await page.clock.fastForward(2_100);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.welcome');
    const mara = prologue.getByTestId('story-character-mara');
    const eyes = mara.getByTestId('character-eyes');
    await expect(mara.getByTestId('character-prop')).toHaveAttribute('data-prop', 'mail-satchel');
    await expect(eyes).toHaveCSS('animation-name', /blink$/);
    const pause = prologue.getByTestId('story-pause');
    await expect(pause.getByTestId('story-pause-icon')).toBeVisible();
    await pause.click();
    await expect(pause.getByTestId('story-play-icon')).toBeVisible();
    await expect(eyes).toHaveCSS('animation-play-state', 'paused');
    await page.clock.fastForward(25_000);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.welcome');
    await pause.click();
    await expect(pause.getByTestId('story-pause-icon')).toBeVisible();
    await expect(eyes).toHaveCSS('animation-play-state', 'running');
    await page.clock.fastForward(12_000);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.assignment');
    await expect(action).toHaveAttribute('data-message-id', 'storySkip');
    const figure = (await prologue.getByTestId('story-character-mara').boundingBox())!;
    const speech = (await prologue.getByTestId('story-line').boundingBox())!;
    expect(speech.y).toBeGreaterThan(figure.y + figure.height);
    await page.clock.fastForward(20_000);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.assignment');
    await expect(action).toHaveAttribute('data-message-id', 'storyContinue');
    await action.click();
    await expect(prologue).toBeHidden();
    await expect(commands).toBeVisible();
    await expectOrder(commands.getByTestId('command-guide-entry'), 'input', 'output');
    await commands.getByTestId('close-command-intro').click();

    await page.reload();
    await expect(prologue).toBeHidden();
    await page.getByTestId('open-campaign-prologue').click();
    await expect(prologue).toBeVisible();
    await expect(action).toHaveAttribute('data-message-id', 'storySkip');
    await page.clock.fastForward(2_100);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.welcome');
    await page.clock.fastForward(12_000);
    await expect(prologue.getByTestId('story-line')).toHaveAttribute('data-line-id', 'prologue.assignment');
    await page.clock.fastForward(12_000);
    await expect(action).toHaveAttribute('data-message-id', 'storyContinue');
    await action.click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '01-the-intake-switch');
    await expect(commands).toBeHidden();
  });

  test('records the worker hint only after it becomes visible beyond the introductions', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('campaign-prologue')).toBeVisible();
    expect((await readProfiles(page))[0].preferences.workerHintSeen).toBe(false);

    await page.getByTestId('prologue-action').click();
    await expect(page.getByTestId('command-intro')).toBeVisible();
    expect((await readProfiles(page))[0].preferences.workerHintSeen).toBe(false);

    await page.getByTestId('close-command-intro').click();
    await expect(page.getByTestId('worker-hint')).toBeVisible();
    await expect.poll(async () => (await readProfiles(page))[0].preferences.workerHintSeen).toBe(true);
  });

  test('shows a still hallway and gives the prologue room on a narrow screen', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: 0 });
    await page.clock.pauseAt(60_000);
    await page.goto('/');
    const prologue = page.getByTestId('campaign-prologue');
    await expect(prologue.getByTestId('story-hall')).toHaveCSS('animation-name', 'none');
    await expect.poll(() => prologue.getByTestId('story-hall-artwork').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect(prologue.getByTestId('story-hall-sign')).toBeInViewport({ ratio: 1 });
    const scene = (await prologue.getByTestId('story-stage').boundingBox())!;
    const audio = (await prologue.getByTestId('story-voice-toggle').boundingBox())!;
    const pause = (await prologue.getByTestId('story-pause').boundingBox())!;
    expect(audio.y).toBeCloseTo(scene.y + 1, 0);
    expect(pause.y).toBeCloseTo(audio.y, 0);
    expect(audio.x + audio.width).toBeCloseTo(pause.x, 0);
    expect(pause.x + pause.width).toBeCloseTo(scene.x + scene.width - 1, 0);

    await page.clock.fastForward(2_100);
    const speech = prologue.getByTestId('story-line');
    await expect(speech).toHaveAttribute('data-speaker', 'mara');
    const bubble = (await speech.boundingBox())!;
    const figure = (await prologue.getByTestId('story-character-mara').boundingBox())!;
    expect(bubble.x).toBeGreaterThanOrEqual(0);
    expect(bubble.x + bubble.width).toBeLessThanOrEqual(360);
    expect(bubble.y).toBeGreaterThan(figure.y + figure.height);
    await expect(prologue.getByTestId('character-eyes')).toHaveCSS('animation-name', 'none');
    await prologue.getByTestId('prologue-action').click();
    await expect(page.getByTestId('command-intro')).toBeVisible();
  });
});
