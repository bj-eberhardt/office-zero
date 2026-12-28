import type { Page } from '@playwright/test';
import translationExpectations from '../fixtures/translation-expectations.json' with { type: 'json' };
import { expect, test } from './fixtures';
import { applyReference, seedProgress } from './helpers';
import { seedProfile } from './profileStorage';

async function installReadingClock(page: Page) {
  // The virtual clock advances reading time independently of Web Audio.
  await page.addInitScript(() => Object.defineProperty(window, 'AudioContext', { value: undefined }));
  await page.clock.install();
}

test.describe('campaign story', () => {
  test.use({ dismissStory: false, dismissCommandIntro: false });

  test('shows the equipment for each office and the local calendar date in dialogue', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.install({ time: new Date(2026, 11, 18, 12) });
    await seedProfile(page, { completed: ['03-stamp-order', '11-adjustment-entries', '12-balance-makeover'], selectedLevelId: '12-balance-makeover' });
    await page.goto('/');
    await page.getByTestId('story-replay-12-balance-makeover').click();

    const story = page.getByTestId('story-dialog');
    await expect(story.getByTestId('story-office-calendar')).toHaveAttribute('datetime', '2026-12-18');
    await expect(story.getByTestId('story-office-calendar')).toBeInViewport({ ratio: 1 });
    const calendar = (await story.getByTestId('story-office-calendar').boundingBox())!;
    const audio = (await story.getByTestId('story-voice-toggle').boundingBox())!;
    expect(calendar.y).toBeGreaterThanOrEqual(audio.y + audio.height);
    for (const id of ['story-office-background', 'story-pneumatic-post', 'story-document-trays', 'story-office-counter']) {
      await expect.poll(() => story.getByTestId(id).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
    await expect(story.getByTestId('story-incoming-belt')).toHaveCount(0);
    await story.getByTestId('story-close').click();
    await page.getByTestId('story-replay-03-stamp-order').click();
    for (const id of ['story-incoming-belt', 'story-outgoing-belt']) {
      await expect.poll(() => story.getByTestId(id).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    }
  });

  test('makes a single-step win available after closing the result and seeking the timeline', { tag: '@sequential' }, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installReadingClock(page);
    await page.goto('/');
    await page.getByTestId('close-command-intro').click();
    await page.getByTestId('command-output').click();
    await page.getByTestId('run-program').click();
    const story = page.getByTestId('story-dialog');
    await expect(page.getByTestId('failure-dialog')).toBeVisible();
    await expect(story).toBeHidden();
    await page.getByTestId('close-failure-dialog').click();
    await applyReference(page, '01-the-intake-switch');
    for (let index = 0; index < 6; index++) await page.getByTestId('step-program').click();
    await page.getByTestId('close-success-dialog').click();
    const timeline = page.getByTestId('playback-timeline');
    await timeline.press('Home');
    await timeline.press('End');
    await expect(story).toBeHidden();
    await expect(page.getByTestId('success-dialog')).toBeHidden();
    await page.getByTestId('level-02-the-recurring-file').click();
    await expect(story).toHaveAttribute('data-after-level', '01-the-intake-switch');
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '01-the-intake-switch.open');
    await page.clock.fastForward(12_000);
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '01-the-intake-switch.reveal');
    await expect(story.getByTestId('story-continue')).toBeDisabled();
    await page.clock.fastForward(12_000);
    await story.getByTestId('story-continue').click();
    await expect(page.getByTestId('command-intro')).toBeVisible();
  });

  test('keeps an unread chapter scene available after reloading and unlocks its replay', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProgress(page, '07-four-and-eight');
    await page.goto('/');
    await page.getByTestId('close-command-intro').click();
    await page.getByTestId('level-08-the-zero-point').click();
    await page.getByTestId('close-command-intro').click();
    await page.getByTestId('control-report-toggle').click();
    await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nJUMP ZERO a\nOUTPUT\nJUMP a');
    await page.getByTestId('officezero-program-apply').click();
    await page.getByTestId('run-program').click();
    await page.getByTestId('success-dialog').getByTestId('next-level').click();
    const story = page.getByTestId('story-dialog');
    await expect(story).toHaveAttribute('data-after-level', '08-the-zero-point');
    await expect(story.getByTestId('story-line')).toHaveCount(1);
    await page.reload();
    await expect(story).toBeHidden();
    await page.getByTestId('level-09-double-advance').click();
    await expect(story).toHaveAttribute('data-after-level', '08-the-zero-point');
    await story.getByTestId('story-skip').click();
    await expect(page.getByTestId('command-intro')).toBeVisible();
    await page.getByTestId('close-command-intro').click();
    await expect(page.getByTestId('chapter-motif')).toHaveAttribute('data-chapter', 'costs');

    await page.getByTestId('story-replay-08-the-zero-point').click();
    await expect(story).toHaveAttribute('data-after-level', '08-the-zero-point');
    await story.getByTestId('story-close').click();
    await expect(page.getByTestId('story-replay-08-the-zero-point')).toBeFocused();
  });

  test('labels the carton at the end of chapter three and hands it to Records', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installReadingClock(page);
    await seedProfile(page, { completed: ['32-warehouse-coordinates'], selectedLevelId: '33-label-digits' });
    await page.goto('/');
    const motif = page.getByTestId('chapter-motif');
    await expect(motif).toHaveAttribute('data-chapter', 'attachments');
    await expect(motif).toHaveAttribute('data-milestone', 'false');
    const prop = motif.getByTestId('chapter-prop-image');
    await expect.poll(() => prop.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    const stage = await page.getByTestId('office-stage').boundingBox();
    const goal = await page.getByTestId('stage-goal').boundingBox();
    const shelf = await motif.boundingBox();
    expect(shelf!.y).toBeGreaterThanOrEqual(stage!.y + stage!.height - 1);
    expect(goal!.y + goal!.height).toBeLessThan(shelf!.y);
    await page.getByTestId('open-chapter-file-note').click();
    await expect(page.getByTestId('chapter-file-note')).toHaveAttribute('open', '');

    await applyReference(page, '33-label-digits');
    await page.getByTestId('run-program').click();
    await page.getByTestId('success-dialog').getByTestId('next-level').click();
    const story = page.getByTestId('story-dialog');
    await expect(story).toHaveAttribute('data-after-level', '33-label-digits');
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', 'mara');
    await page.clock.fastForward(12_000);
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', 'ruth');
    await expect(story.getByTestId('story-handoff')).toBeVisible();
    await expect(motif).toHaveAttribute('data-milestone', 'true');
    await story.getByTestId('story-continue').click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '34-channel-codes');
    await expect(motif).toHaveAttribute('data-chapter', 'records');
  });

  test('continues from the previous ending into the wind-down chapter', async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installReadingClock(page);
    await seedProfile(page, { completed: ['44-factor-register'], selectedLevelId: '45-sorting-central' });
    await page.goto('/');
    await applyReference(page, '45-sorting-central');
    await page.getByTestId('run-program').click();
    await page.getByTestId('next-level').click();
    const story = page.getByTestId('story-dialog');
    await expect(story).toHaveAttribute('data-after-level', '45-sorting-central');
    await expect(story.getByTestId('story-character-toni').getByTestId('character-prop')).toHaveAttribute('data-prop', 'ledger');
    await expect(story.getByTestId('story-character-ruth').getByTestId('character-prop')).toHaveAttribute('data-prop', 'file-folder');
    for (const [index, speaker] of ['mara', 'toni', 'ruth'].entries()) {
      if (index) await page.clock.fastForward(12_000);
      await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', speaker);
    }
    await story.getByTestId('story-continue').click();
    await expect(story).toBeHidden();
    await page.reload();
    const mission = page.getByTestId('current-mission');
    const motif = page.getByTestId('chapter-motif');
    await expect(mission).toHaveAttribute('data-level-id', '46-deadline-extension');
    await expect(motif).toHaveAttribute('data-chapter', 'wind-down');
    await expect.poll(() => motif.getByTestId('chapter-prop-image').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

    for (const [id, next, op] of [
      ['46-deadline-extension', '47-return-date', 'mod'],
      ['47-return-date', '48-weekly-workload', 'jumpEmpty'],
      ['48-weekly-workload', '49-two-registers', null],
    ] as const) {
      await applyReference(page, id);
      await page.getByTestId('run-program').click();
      await page.getByTestId('next-level').click();
      await story.getByTestId('story-skip').click();
      await expect(mission).toHaveAttribute('data-level-id', next);
      if (op) {
        const intro = page.getByTestId('command-intro');
        await expect(intro.getByTestId('command-guide-entry')).toHaveAttribute('data-op', op);
        await intro.getByTestId('close-command-intro').click();
      }
    }

    await applyReference(page, '49-two-registers');
    await page.getByTestId('run-program').click();
    await page.getByTestId('next-level').click();
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', 'ruth');
    await page.clock.fastForward(12_000);
    await expect(story.getByTestId('story-handoff')).toHaveAttribute('src', /wind-down-plan\.png$/);
    await story.getByTestId('story-continue').click();
    await expect(mission).toHaveAttribute('data-level-id', '50-appointment-book');

    await applyReference(page, '50-appointment-book');
    await page.getByTestId('run-program').click();
    await page.getByTestId('next-level').click();
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '50-appointment-book.1');
    await page.clock.fastForward(12_000);
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '50-appointment-book.2');
    await page.clock.fastForward(12_000);
    await expect(story.getByTestId('story-line')).toHaveAttribute('data-line-id', '50-appointment-book.3');
    await story.getByTestId('story-continue').click();
    await expect(mission).toHaveAttribute('data-level-id', '51-the-fine-print');
  });

  test('opens the new chapter from an already completed decision', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedProfile(page, {
      completed: ['44-factor-register', '45-sorting-central'],
      selectedLevelId: '45-sorting-central',
      seenScenes: ['45-sorting-central'],
    });
    await page.goto('/');
    await page.getByTestId('level-46-deadline-extension').click();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '46-deadline-extension');
  });

  test('reads the contract scene and opens content review on touch', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installReadingClock(page);
    await seedProfile(page, { completed: ['50-appointment-book'], selectedLevelId: '51-the-fine-print' });
    await page.goto('/');
    await applyReference(page, '51-the-fine-print');
    await page.getByTestId('run-program').click();
    await page.getByTestId('next-level').click();
    const story = page.getByTestId('story-dialog');
    await expect(story).toHaveAttribute('data-after-level', '51-the-fine-print');
    for (const [index, speaker] of ['mara', 'toni', 'ruth'].entries()) {
      if (index) await page.clock.fastForward(12_000);
      await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', speaker);
    }
    await expect(page.getByTestId('chapter-motif')).toHaveAttribute('data-milestone', 'true');
    await expect.poll(() => page.getByTestId('chapter-milestone-prop').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await story.getByTestId('story-continue').click();
    await expect(story).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', '52-full-version-on-request');
    await expect(page.getByTestId('chapter-motif')).toHaveAttribute('data-chapter', 'content-review');
  });

  test('completes content review from a saved contract and leaves the carton ready for handover', async ({ page }) => {
    test.setTimeout(90_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installReadingClock(page);
    await seedProfile(page, {
      completed: ['50-appointment-book', '51-the-fine-print'],
      selectedLevelId: '51-the-fine-print',
      seenScenes: ['51-the-fine-print'],
    });
    await page.goto('/');
    await page.getByTestId('level-52-full-version-on-request').click();
    const mission = page.getByTestId('current-mission');
    const story = page.getByTestId('story-dialog');
    await expect(mission).toHaveAttribute('data-level-id', '52-full-version-on-request');
    const motifImage = page.getByTestId('chapter-motif').getByTestId('chapter-prop-image');
    await expect(motifImage).toHaveAttribute('src', /records\.png$/);
    await expect.poll(() => motifImage.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

    for (const [id, next] of [
      ['52-full-version-on-request', '53-room-in-the-register'],
      ['53-room-in-the-register', '54-number-verified'],
      ['54-number-verified', '55-which-side-is-the-front'],
    ] as const) {
      await applyReference(page, id);
      await page.getByTestId('run-program').click();
      await page.getByTestId('next-level').click();
      await expect(story).toHaveAttribute('data-after-level', id);
      await story.getByTestId('story-skip').click();
      await expect(mission).toHaveAttribute('data-level-id', next);
    }

    await applyReference(page, '55-which-side-is-the-front');
    await page.getByTestId('run-program').click();
    await page.getByTestId('next-level').click();
    await expect(story).toHaveAttribute('data-after-level', '55-which-side-is-the-front');
    for (const [index, speaker] of ['ruth', 'toni', 'mara'].entries()) {
      if (index) await page.clock.fastForward(12_000);
      await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', speaker);
    }
    await story.getByTestId('story-continue').click();
    await expect(story).toBeHidden();
    await page.reload();
    await expect(page.getByTestId('chapter-motif')).toHaveAttribute('data-milestone', 'false');
    await expect(mission).toHaveAttribute('data-level-id', '56-closed-by-head-office');
  });

  test('reads the clearance and can replay the outro with reduced motion on touch', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await installReadingClock(page);
    await seedProfile(page, { completed: ['55-which-side-is-the-front'], selectedLevelId: '56-closed-by-head-office' });
    await page.goto('/');
    await applyReference(page, '56-closed-by-head-office');
    await page.getByTestId('run-program').click();
    await page.getByTestId('open-final-story-scene').click();
    const story = page.getByTestId('story-dialog');
    for (const [index, speaker] of ['mara', 'toni', 'ruth'].entries()) {
      if (index) await page.clock.fastForward(12_000);
      await expect(story.getByTestId('story-line')).toHaveAttribute('data-speaker', speaker);
    }

    await page.clock.fastForward(12_000);
    const outro = story.getByTestId('campaign-outro');
    await expect(outro).toHaveAttribute('data-finished', 'true');
    await expect(outro.getByTestId('outro-end-card')).toBeVisible();
    await expect(outro.getByTestId(/^outro-character-/)).toHaveCount(3);
    await expect(outro.getByTestId('outro-pause')).toHaveCount(0);
    await story.getByTestId('outro-close').click();
    await expect(story).toBeHidden();
    await expect(page.getByTestId('run-program')).toBeFocused();
    await page.reload();
    await expect(page.getByTestId('chapter-motif')).toHaveAttribute('data-milestone', 'true');
    await page.getByTestId('story-replay-56-closed-by-head-office').click();
    await story.getByTestId('story-continue').click();
    await expect(outro).toBeVisible();
    await story.getByTestId('outro-close').click();
    await expect(page.getByTestId('story-replay-56-closed-by-head-office')).toBeFocused();
  });

  for (const language of ['de', 'en'] as const) {
    test(`shows the localized door sign and pauses its removal in the ${language} outro`, { tag: '@sequential' }, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await seedProfile(page, {
        completed: ['55-which-side-is-the-front', '56-closed-by-head-office'],
        selectedLevelId: '56-closed-by-head-office',
        preferences: { language },
      });
      await page.goto('/');
      await page.getByTestId('story-replay-56-closed-by-head-office').click();
      const story = page.getByTestId('story-dialog');
      await story.getByTestId('story-continue').click();
      const outro = story.getByTestId('campaign-outro');
      const hall = outro.getByTestId('outro-hall');
      const street = outro.getByTestId('outro-street');
      const pause = outro.getByTestId('outro-pause');
      const sign = hall.getByTestId('story-hall-sign');

      const scene = (await outro.boundingBox())!;
      const control = (await pause.boundingBox())!;
      expect(control.y).toBeCloseTo(scene.y + 1, 0);
      expect(control.x + control.width).toBeCloseTo(scene.x + scene.width - 1, 0);

      await expect(pause.getByTestId('story-pause-icon')).toBeVisible();
      await pause.click();
      await expect(pause).toHaveCSS('outline-style', 'solid');
      await expect(pause).toHaveCSS('outline-offset', /^-/);
      await expect(pause.getByTestId('story-play-icon')).toBeVisible();
      await expect(sign).toHaveText(translationExpectations[language].windDownOffice);
      await expect(hall).toHaveCSS('animation-play-state', 'paused');
      await expect(sign).toHaveCSS('animation-play-state', 'paused');
      await expect(street).toHaveCSS('animation-play-state', 'paused');
      await expect(outro).toHaveAttribute('data-finished', 'false');

      await pause.click();
      await expect(pause.getByTestId('story-pause-icon')).toBeVisible();
      await expect(street).toHaveCSS('animation-play-state', 'running');
      await expect(sign).toHaveCSS('opacity', '0');
    });
  }

  test('previews the chapter files on touch without writing progress in debug mode', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?debug=1');
    await page.getByTestId('close-command-intro').click();
    await page.getByTestId('level-43-courier-chain').click();
    const motif = page.getByTestId('chapter-motif');
    await expect(motif).toHaveAttribute('data-chapter', 'records');
    await expect.poll(() => motif.getByTestId('chapter-prop-image').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await page.getByTestId('open-chapter-file-note').click();
    await expect(page.getByTestId('chapter-file-note')).toHaveAttribute('open', '');
    await page.getByTestId('story-replay-45-sorting-central').click();
    const story = page.getByTestId('story-dialog');
    await expect(story).toHaveAttribute('data-after-level', '45-sorting-central');
    await expect(story.getByTestId('story-stage')).toHaveAttribute('data-chapter', 'decision');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('story-replay-45-sorting-central')).toBeFocused();
    expect(await page.evaluate(() => indexedDB.databases())).toEqual([]);
  });

  test('scrolls the full assignment list with the workspace in both desktop layouts', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await seedProfile(page, { selectedLevelId: '01-the-intake-switch', preferences: { reducedMotion: true } });
    await page.goto('/');
    const rail = page.getByTestId('level-rail');
    const toggle = rail.getByTestId('toggle-level-rail');
    const heading = rail.getByTestId('level-rail-heading');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(heading.getByRole('heading', { name: 'Level', exact: true })).toHaveCount(0);
    await expect(rail.getByRole('heading').first()).toBeVisible();
    await expect(heading).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

    for (const expanded of [true, false]) {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

      await expect(rail.getByTestId('level-56-closed-by-head-office')).toBeInViewport();
      expect(await rail.evaluate((element) => element.scrollHeight - element.clientHeight)).toBe(0);
      await expect(toggle).toBeInViewport({ ratio: 1 });
      await expect(heading).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
      await expect(page.getByTestId('scene-card')).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId('command-input')).toBeInViewport({ ratio: 1 });
      await expect(page.getByTestId('program-editor')).toBeInViewport({ ratio: 1 });
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', String(!expanded));
    }
  });

  test('preserves the desktop page position when restoring a late assignment and toggling the rail', async ({ page }) => {
    // Given
    await page.setViewportSize({ width: 1280, height: 720 });
    const levelId = '56-closed-by-head-office';
    await seedProfile(page, {
      completed: ['55-which-side-is-the-front', levelId],
      selectedLevelId: levelId,
      preferences: { reducedMotion: true },
    });
    const mission = page.getByTestId('current-mission');
    await page.goto('/');
    await expect(mission).toHaveAttribute('data-level-id', levelId);

    // When
    await page.reload();

    // Then
    await expect(mission).toHaveAttribute('data-level-id', levelId);
    await expect(page.getByTestId('level-objective')).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId(`level-${levelId}`)).toHaveAttribute('aria-current', 'step');
    await page.evaluate(() => window.scrollTo(0, 480));
    const toggle = page.getByTestId('toggle-level-rail');
    for (const expanded of [false, true]) {
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', String(expanded));
      expect(await page.evaluate(() => window.scrollY)).toBe(480);
    }
  });

  test.describe('horizontal level rail', () => {
    test.use({ hasTouch: true, isMobile: true, reducedMotion: 'reduce', dismissPrologue: false });

    test('keeps one left-aligned Level heading above the scrolling levels', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seedProfile(page, { selectedLevelId: '01-the-intake-switch', preferences: { levelRailCollapsed: false } });
      await page.goto('/');
      const rail = page.getByTestId('level-rail');
      const heading = rail.getByTestId('level-rail-heading');
      const first = rail.getByTestId('level-01-the-intake-switch');
      const last = rail.getByTestId('level-56-closed-by-head-office');
      await expect(first).toBeInViewport();
      await expect(heading.getByRole('heading', { name: 'Level', exact: true })).toBeVisible();
      await expect(rail.getByRole('heading')).toHaveCount(1);
      const start = (await heading.boundingBox())!;
      expect(start.x).toBe((await rail.boundingBox())!.x);
      expect(start.y + start.height).toBeLessThanOrEqual((await first.boundingBox())!.y);

      await last.evaluate(item => item.scrollIntoView({ inline: 'end', block: 'nearest', behavior: 'instant' }));

      await expect(last).toBeInViewport();
      await expect(first).not.toBeInViewport();
      expect(await heading.boundingBox()).toEqual(start);
    });

    test('separates the prologue and each level while keeping replay inside its tile', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seedProfile(page, { completed: ['01-the-intake-switch'], selectedLevelId: '01-the-intake-switch' });
      await page.goto('/');

      const intro = page.getByTestId('open-campaign-prologue');
      const first = page.getByTestId('level-01-the-intake-switch');
      const replay = page.getByTestId('story-replay-01-the-intake-switch');
      const second = page.getByTestId('level-02-the-recurring-file');
      await expect(replay).toBeInViewport({ ratio: 1 });
      await expect(intro).not.toHaveCSS('border-color', 'rgba(0, 0, 0, 0)');
      const introBox = (await intro.boundingBox())!;
      const firstBox = (await first.boundingBox())!;
      const replayBox = (await replay.boundingBox())!;
      const nextBox = (await second.boundingBox())!;
      expect(firstBox.x - (introBox.x + introBox.width)).toBeGreaterThanOrEqual(8);
      expect(replayBox.x).toBeCloseTo(firstBox.x + firstBox.width, 0);
      expect(nextBox.x - (replayBox.x + replayBox.width)).toBeGreaterThanOrEqual(8);

      await intro.tap();
      await expect(page.getByTestId('campaign-prologue')).toBeVisible();
    });

    test('reserves the full replay hit area between consecutive long German level names', async ({ page }) => {
      await page.setViewportSize({ width: 384, height: 832 });
      const levels = ['17-letter-distance', '18-correcting-the-scan-order'];
      await seedProfile(page, {
        completed: ['16-discrepancy-log', ...levels],
        selectedLevelId: levels[0],
        preferences: { reducedMotion: true },
      });
      await page.goto('/');

      for (const levelId of levels) {
        const replay = page.getByTestId(`story-replay-${levelId}`);
        await replay.evaluate(button => button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'instant' }));
        await expect(replay).toBeInViewport({ ratio: 1 });

        // A button can be inside the viewport but covered by the next level.
        const button = (await replay.boundingBox())!;
        await page.touchscreen.tap(button.x + button.width - 4, button.y + button.height / 2);
        await expect(page.getByTestId('story-dialog')).toHaveAttribute('data-after-level', levelId);
        await page.getByTestId('story-close').tap();
        await expect(page.getByTestId('story-dialog')).toBeHidden();
      }
    });

    for (const [width, height] of [[320, 740], [384, 832], [390, 844], [412, 915], [740, 390]]) {
      test(`keeps the active level and its replay button fully tappable at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await seedProfile(page, {
          completed: ['17-letter-distance', '18-correcting-the-scan-order'],
          selectedLevelId: '18-correcting-the-scan-order',
        });

        await page.goto('/');

        const current = page.getByTestId('level-18-correcting-the-scan-order');
        const replay = page.getByTestId('story-replay-18-correcting-the-scan-order');
        await expect(current).toHaveAttribute('aria-current', 'step');
        await expect(replay).toBeInViewport({ ratio: 1 });
        await expect(current).toBeInViewport({ ratio: 1 });
        const bounds = (await replay.boundingBox())!;
        expect(bounds.width).toBeGreaterThanOrEqual(48);
        expect(bounds.height).toBeGreaterThanOrEqual(48);

        await replay.tap({ position: { x: 5, y: 5 } });

        await expect(page.getByTestId('story-dialog')).toHaveAttribute('data-after-level', '18-correcting-the-scan-order');
        await expect(current).toHaveAttribute('aria-current', 'step');
      });
    }
  });

  test('offers replay directly on completed levels and scrolls the active level into view on load', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 600 });
    await seedProfile(page, { completed: ['11-adjustment-entries'], selectedLevelId: '12-balance-makeover' });
    await page.goto('/');

    await expect(page.getByTestId('open-story-archive')).toHaveCount(0);
    const replay = page.getByTestId('level-rail').getByTestId('story-replay-11-adjustment-entries');
    await expect(replay).toBeHidden();
    await expect(page.getByTestId('level-rail-heading').getByRole('heading', { name: 'Level', exact: true })).toHaveCount(0);
    const currentLevel = page.getByTestId('level-12-balance-makeover');
    await expect(currentLevel).toHaveAttribute('aria-current', 'step');
    await expect.poll(() => currentLevel.evaluate((item) => {
      const rail = item.closest('[data-testid="level-rail"]')!;
      const railBounds = rail.getBoundingClientRect();
      const itemBounds = item.getBoundingClientRect();
      return itemBounds.top >= railBounds.top && itemBounds.bottom <= railBounds.bottom;
    })).toBe(true);

    await page.getByTestId('toggle-level-rail').click();
    await expect(replay).toBeVisible();
    await expect(page.getByTestId('story-replay-12-balance-makeover')).toHaveCount(0);
    await expect(currentLevel).toBeInViewport();
    await replay.click();
    await expect(page.getByTestId('story-dialog')).toHaveAttribute('data-after-level', '11-adjustment-entries');
    await page.keyboard.press('Escape');
    await expect(replay).toBeFocused();
    await expect(currentLevel).toHaveAttribute('aria-current', 'step');
  });
});
