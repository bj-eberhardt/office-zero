import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { parseProgramText } from '../../src/lib/core/programText';
import { opCodes } from '../../src/lib/core/types';
import references from '../../src/lib/debug/reference-programs.json' with { type: 'json' };
import { expect, test } from './fixtures';
import { applyReference } from './helpers';
import { openStoragePage, readProfiles, seedProfile } from './profileStorage';

test.use({ dismissProfileCreation: false, dismissPrologue: false });

async function createPlayer(page: Page, name: string) {
  const profileName = page.getByTestId('profile-name');
  await profileName.fill(name);
  await profileName.press('Enter');
  await page.getByTestId('prologue-action').click();
}

test('creates a profile and edits a program without randomUUID on a debug HTTP origin', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'randomUUID', { value: undefined });
  });
  await page.goto('/');
  await page.getByTestId('start-game').click();

  await createPlayer(page, 'Mobile');
  await page.getByTestId('command-input').click();
  await page.getByTestId('command-output').click();

  const [profile] = await readProfiles(page);
  expect(profile.id).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  await page.reload();
  await expect(page.getByTestId('program-row')).toHaveCount(2);
});

test('keeps progress chips together and actions reachable at narrow widths', async ({ page }) => {
  await seedProfile(page, {
    name: 'Donaudampfschifffahrtsgesellschaft',
    additionalNames: Array.from({ length: 10 }, (_, index) => `Profil ${index + 1}`),
    completed: ['01-the-intake-switch'],
    selectedLevelId: '02-the-recurring-file',
  });
  await page.goto('/');
  const trigger = page.getByTestId('open-profiles');
  await trigger.click();
  const dialog = page.getByTestId('profile-dialog');
  const close = dialog.getByTestId('close-profiles');
  const select = dialog.getByTestId('select-profile').first();
  const download = dialog.getByTestId('export-profile').first();
  const remove = dialog.getByTestId('delete-profile').first();
  await expect(close).toBeVisible();
  await expect(select).toBeVisible();
  await close.press('Tab');
  await expect(select).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(download).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(remove).toBeFocused();

  for (const width of [320, 390, 1360]) {
    await page.setViewportSize({ width, height: 740 });
    const level = (await dialog.getByTestId('profile-highest-level').first().boundingBox())!;
    const date = (await dialog.getByTestId('profile-completed-date').boundingBox())!;
    const exportButton = (await download.boundingBox())!;
    const deleteButton = (await remove.boundingBox())!;
    expect(level.y).toBeCloseTo(date.y, 0);
    expect(date.x + date.width).toBeLessThan(exportButton.x);
    expect(deleteButton.x + deleteButton.width).toBeLessThan(width);
    if (width <= 420) expect(exportButton.y + exportButton.height).toBeLessThanOrEqual(deleteButton.y);
  }

  const create = dialog.getByTestId('new-profile');
  const footerBefore = await create.boundingBox();
  await dialog.getByTestId('select-profile').last().focus();
  await expect.poll(() => dialog.getByTestId('profile-list-body').evaluate((body) => body.scrollTop)).toBeGreaterThan(0);
  expect(await create.boundingBox()).toEqual(footerBefore);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await close.click();
  await expect(trigger).toBeFocused();
});

test('transfers exactly one profile to a fresh browser without selecting it', async ({ page, browser }) => {
  const firstLevel = '01-the-intake-switch';
  const nextLevel = '02-the-recurring-file';
  const firstInstructions = (['input', 'output', 'input', 'output', 'input', 'output'] as const)
    .map((op, index) => ({ id: index === 0 ? 'first-input' : `first-${index}`, op }));
  const firstProof = { seed: 0, instructions: firstInstructions, steps: 12 };
  await seedProfile(page, {
    name: 'Alex',
    additionalNames: ['Bea'],
    completed: [firstLevel],
    proofs: { [firstLevel]: { size: firstProof, speed: firstProof } },
    seenScenes: [firstLevel],
    selectedLevelId: nextLevel,
    preferences: { language: 'en', workerVariant: 'female', workflowPosition: { x: 65, y: 120 } },
    programs: [
      { id: 'first', levelId: firstLevel, instructions: firstInstructions, updatedAt: 1 },
      { id: 'next', levelId: nextLevel, instructions: [{ id: 'next-input', op: 'input' }], updatedAt: 2 },
    ],
  });
  await page.goto('/');
  await page.getByTestId('open-profiles').click();
  const inactiveDownload = page.waitForEvent('download');
  await page.getByTestId('export-profile').and(page.locator('[data-profile-name="Bea"]')).click();
  const inactiveFile = await inactiveDownload;
  expect(inactiveFile.suggestedFilename()).toBe('office-zero-bea.json');
  expect(JSON.parse(await readFile(await inactiveFile.path(), 'utf8')).profile).toMatchObject({ name: 'Bea', programs: [] });
  const activeDownload = page.waitForEvent('download');
  await page.getByTestId('export-profile').and(page.locator('[data-profile-name="Alex"]')).click();
  const activeFile = await activeDownload;
  expect(activeFile.suggestedFilename()).toBe('office-zero-alex.json');
  const edited = JSON.parse(await readFile(await activeFile.path(), 'utf8'));
  edited.profile.progress[firstLevel].bestSpeed = 1;
  edited.profile.progress[firstLevel].bestSize = 1;
  edited.profile.progress[nextLevel] = { completedAt: 1, sizePassed: true, speedPassed: true };

  const destination = await browser.newContext({ viewport: { width: 320, height: 740 } });
  try {
    const target = await destination.newPage();
    await target.goto(new URL('/', page.url()).href);
    await target.getByTestId('start-game').click();
    await expect(target.getByTestId('required-profile-creation').getByTestId('import-profile')).toBeVisible();
    const chooser = target.waitForEvent('filechooser');
    await target.getByTestId('import-profile').press('Enter');
    await (await chooser).setFiles({ name: activeFile.suggestedFilename(), mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(edited)) });
    await expect(target.getByTestId('profile-import-name')).toHaveValue('Alex');
    await expect(target.getByTestId('profile-import-progress')).toHaveAttribute('data-completed-count', '1');
    await expect(target.getByTestId('profile-transfer-warning')).toHaveAttribute('data-unverified-levels', '1');
    await expect.poll(() => readProfiles(target)).toEqual([]);
    await target.getByTestId('confirm-profile-import').click();
    const imported = target.getByTestId('select-profile');
    await expect(imported).toBeFocused();
    await expect(target.getByTestId('open-profiles')).toHaveCount(0);
    const [profile] = await readProfiles(target);
    expect(profile.id).not.toBe('test-profile');
    expect(profile).toMatchObject({
      name: 'Alex', selectedLevelId: nextLevel, seenScenes: [firstLevel],
      progress: { [firstLevel]: { completedAt: 1, sizePassed: true, speedPassed: true, bestSpeed: 12, bestSize: 6 } },
      preferences: { language: 'en', workerVariant: 'female', workflowPosition: null },
    });
    expect(profile.progress[nextLevel]).toBeUndefined();
    await imported.press('Enter');
    await expect(target.getByTestId('open-profiles')).toHaveAttribute('data-profile-name', 'Alex');
    await expect(target.getByTestId('current-mission')).toHaveAttribute('data-level-id', nextLevel);
    await expect(target.getByTestId('program-row').first()).toHaveAttribute('data-instruction-id', 'next-input');
    await target.getByTestId(`level-${firstLevel}`).click();
    await expect(target.getByTestId('program-row').first()).toHaveAttribute('data-instruction-id', 'first-input');
    await expect(target.getByTestId('best-size')).toHaveText('6/6');
    await expect(target.getByTestId('best-speed')).toHaveAttribute('data-steps', '12');
    await expect(target.getByTestId('best-speed')).toHaveAttribute('data-target', '12');
    await expect(target.getByTestId('saved-size-goal').getByTestId('goal-status')).toHaveAttribute('data-passed', 'true');
  } finally {
    await destination.close();
  }
});

test('previews import conflicts and rolls back a failed import before retrying', async ({ page }) => {
  const levelId = '01-the-intake-switch';
  await seedProfile(page, {
    name: 'Alex', additionalNames: ['Alex (2)'], completed: [levelId], selectedLevelId: levelId,
    programs: [{ id: 'program', levelId, instructions: [{ id: 'input', op: 'input' }], updatedAt: 12 }],
  });
  await page.goto('/');
  await page.getByTestId('open-profiles').click();
  const download = page.waitForEvent('download');
  await page.getByTestId('export-profile').and(page.locator('[data-profile-name="Alex"]')).click();
  const path = await (await download).path();
  await expect(page.getByTestId('profile-transfer-warning')).toHaveAttribute('data-unverified-levels', '1');
  const original = await readProfiles(page);
  const input = page.getByTestId('profile-import-file');
  const error = page.getByTestId('profile-error');
  const name = page.getByTestId('profile-import-name');
  const confirm = page.getByTestId('confirm-profile-import');

  await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{') });
  await expect(error).toHaveAttribute('data-message-id', 'profiles.invalidFile');
  const future = JSON.parse(await readFile(path, 'utf8'));
  future.version += 1;
  await input.setInputFiles({ name: 'future.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(future)) });
  await expect(error).toHaveAttribute('data-message-id', 'profiles.unsupportedVersion');
  await input.setInputFiles(path);
  await expect(name).toHaveValue('Alex (3)');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('import-profile')).toBeFocused();
  expect(await readProfiles(page)).toEqual(original);

  await input.setInputFiles(path);
  await name.fill(' alex ');
  await confirm.click();
  await expect(error).toHaveAttribute('data-message-id', 'profiles.duplicateName');
  await name.fill('Alex kopiert');
  await page.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      const request = add.call(this, value, key);
      if (this.name === 'profilePrograms') {
        IDBObjectStore.prototype.add = add;
        request.addEventListener('success', () => this.transaction.abort(), { once: true });
      }
      return request;
    };
  });
  await confirm.click();
  await expect(error).toHaveAttribute('data-message-id', 'profiles.storageError');
  expect(await readProfiles(page)).toEqual(original);
  await confirm.click();
  await expect(page.getByTestId('select-profile').and(page.locator('[data-profile-name="Alex kopiert"]'))).toBeFocused();
  await expect(page.getByTestId('open-profiles')).toHaveAttribute('data-profile-name', 'Alex');
  const localProfiles = await readProfiles(page);
  expect(localProfiles).toEqual(expect.arrayContaining(original));
  expect(localProfiles).toHaveLength(3);
});

test('feeds the localized greeting into the preview and switches language before profile creation', async ({ page }) => {
  await page.goto('/');
  const welcome = page.getByTestId('welcome-screen');
  await expect(welcome).toBeVisible();
  await expect(page.getByTestId('profile-dialog')).toHaveCount(0);
  await expect(page.getByTestId('program-editor')).toHaveCount(0);
  const stage = welcome.getByTestId('office-stage');
  await expect(stage).toHaveAttribute('data-input-packages', JSON.stringify([...'WILLKOMMEN BEI OFFICE ZERO.']));
  await expect(welcome.getByTestId('office-worker')).toHaveCount(0);
  await expect(welcome.getByTestId('welcome-command-output')).toHaveAttribute('data-active', 'true');
  await expect(stage).toHaveAttribute('data-output-count', '1');
  await page.getByTestId('toggle-language').click();
  await expect(page).toHaveURL('/en/');
  await expect(page.getByTestId('app')).toHaveAttribute('lang', 'en');
  await expect(stage).toHaveAttribute('data-input-packages', JSON.stringify([...'WELCOME TO OFFICE ZERO.']));
  await expect(stage).toHaveAttribute('data-output-count', '0');
  await page.getByTestId('start-game').click();
  await expect(page.getByTestId('profile-language-en')).toBeChecked();
  await expect(page.getByTestId('profile-name')).toBeFocused();
});

test('keeps the preview still with reduced motion and fits small screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en/');
  const preview = page.getByTestId('welcome-demo');
  await expect(preview.getByTestId('office-canvas')).toBeVisible();
  await expect(preview).toHaveAttribute('data-motion', 'static');
  await expect(preview.getByTestId('office-stage')).toHaveAttribute('data-input-packages', JSON.stringify([...'WELCOME TO OFFICE ZERO.']));
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.getByTestId('start-game')).toBeInViewport();
    const stage = preview.getByTestId('office-stage');
    await expect(stage).toHaveAttribute('data-output-count', '0');
    await expect.poll(async () => {
      const bounds = await stage.boundingBox();
      return bounds && Math.round(bounds.width / bounds.height * 10);
    }).toBe(width === 320 ? 13 : 21);
  }
  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(preview.getByTestId('office-stage')).toHaveAttribute('data-output-count', '1');
});

test('offers a retry when profile storage is unavailable on startup', async ({ page }) => {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name, version) {
      if (name === 'office-zero') {
        IDBFactory.prototype.open = open;
        throw new DOMException('Storage unavailable', 'SecurityError');
      }
      return open.call(this, name, version);
    };
  });
  await page.goto('/');
  await expect(page.getByTestId('startup-error')).toBeVisible();
  await page.getByTestId('retry-profiles').click();
  await expect(page.getByTestId('start-game')).toBeEnabled();
  await expect(page.getByTestId('startup-error')).toHaveCount(0);
  await expect(page.getByTestId('profile-dialog')).toHaveCount(0);
});

test('requires a profile and restores the last selected profile and its program', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('start-game').click();
  const dialog = page.getByTestId('profile-dialog');
  const name = dialog.getByTestId('profile-name');
  await expect(name).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('program-editor')).toBeHidden();

  const german = dialog.getByTestId('profile-language-de');
  const english = dialog.getByTestId('profile-language-en');
  await expect(dialog.getByTestId('language-flag')).toHaveCount(2);
  await german.check();
  await german.press('ArrowRight');
  await expect(english).toBeChecked();
  await expect(german).not.toBeChecked();
  await expect(english).toBeFocused();
  await english.press('ArrowLeft');
  await expect(german).toBeChecked();
  await expect(english).not.toBeChecked();
  await name.fill('Mara');
  await name.press('Enter');
  const profiles = page.getByTestId('open-profiles');
  await expect(profiles).toHaveAttribute('data-profile-name', 'Mara');
  await page.getByTestId('prologue-action').click();
  await page.getByTestId('command-input').click();
  await page.getByTestId('toggle-language').click();

  await profiles.click();
  await dialog.getByTestId('new-profile').click();
  await name.fill(' mara ');
  await name.press('Enter');
  await expect(dialog.getByTestId('profile-error')).toHaveAttribute('data-message-id', 'profiles.duplicateName');
  await name.fill('Toni');
  await name.press('Enter');
  await expect(profiles).toHaveAttribute('data-profile-name', 'Toni');
  await page.getByTestId('prologue-action').click();
  await expect(page.getByTestId('program-row')).toHaveCount(0);
  await page.reload();
  await expect(profiles).toHaveAttribute('data-profile-name', 'Toni');
  await expect(page.getByTestId('welcome-screen')).toHaveCount(0);
  await expect(page.getByTestId('app')).toHaveAttribute('lang', 'en');

  await profiles.click();
  await dialog.getByTestId('select-profile').first().click();
  await expect(profiles).toHaveAttribute('data-profile-name', 'Mara');
  await expect(page.getByTestId('program-row')).toHaveCount(1);
  await page.getByTestId('toggle-language').click();
  await page.reload();
  await expect(page.getByTestId('app')).toHaveAttribute('lang', 'de');
  await expect(page.getByTestId('program-row')).toHaveCount(1);
});

test('preserves the first completion and independently accumulates both goals', async ({ page }) => {
  const level = '11-adjustment-entries';
  const firstTime = new Date('2026-12-19T13:00:00Z');
  await page.addInitScript(() => {
    const getRandomValues = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array && values.length === 1) {
        values[0] = 0;
        return values;
      }
      return getRandomValues(values);
    };
  });
  await page.clock.setFixedTime(firstTime);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedProfile(page, { completed: ['10-two-rates'], selectedLevelId: level });
  await page.goto('/');

  const progress = page.getByTestId('mission-progress');
  const entry = page.getByTestId(`level-${level}`);
  const stars = entry.getByTestId(/^level-star-/);
  const completionStatus = progress.getByTestId('saved-completion').getByTestId('goal-status');
  const sizeStatus = progress.getByTestId('saved-size-goal').getByTestId('goal-status');
  const speedStatus = progress.getByTestId('saved-speed-goal').getByTestId('goal-status');
  await expect(progress).toHaveAttribute('data-completed', 'false');
  await expect(completionStatus).toHaveAttribute('data-passed', 'false');
  const completedEntry = page.getByTestId('level-10-two-rates');
  await expect(completedEntry.getByTestId('level-star-completion')).toHaveAttribute('fill', 'currentColor');
  await expect(completedEntry.getByTestId('level-star-speed')).toHaveAttribute('fill', 'none');
  await expect(completedEntry.getByTestId('level-star-size')).toHaveAttribute('fill', 'none');
  await expect(stars).toHaveCount(0);
  await page.getByTestId('control-report-toggle').click();
  await page.getByTestId('officezero-program-source').fill('a:\nINPUT\nJUMP NEGATIVE n\nJUMP p\nn:\nSTORE 0\nADD 0\np:\nOUTPUT\nJUMP a');
  await page.getByTestId('officezero-program-apply').click();
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('challenge-size')).toHaveAttribute('data-passed', 'true');
  await expect(page.getByTestId('challenge-speed')).toHaveAttribute('data-passed', 'false');
  await expect(page.getByTestId('challenge-size').getByTestId('goal-status')).toHaveAttribute('data-passed', 'true');
  await expect(page.getByTestId('challenge-speed').getByTestId('goal-status')).toHaveAttribute('data-passed', 'false');
  const bestSize = Number(await page.getByTestId('challenge-size').getAttribute('data-count'));
  const sizeTarget = await page.getByTestId('challenge-size').getAttribute('data-target');
  const speedTarget = await page.getByTestId('challenge-speed').getAttribute('data-target');
  await page.getByTestId('close-success-dialog').click();
  await expect(completionStatus).toHaveAttribute('data-passed', 'true');
  await expect(progress.getByTestId('best-size')).toHaveText(`${bestSize}/${sizeTarget}`);
  await expect(entry.getByTestId('level-star-completion')).toBeVisible();
  await expect(entry.getByTestId('level-star-size')).toHaveAttribute('fill', 'currentColor');
  await expect(entry.getByTestId('level-star-speed')).toHaveAttribute('fill', 'none');
  await expect(sizeStatus).toHaveAttribute('data-passed', 'true');
  await expect(speedStatus).toHaveAttribute('data-passed', 'false');
  const firstSpeed = Number(await page.getByTestId('best-speed').getAttribute('data-steps'));

  await page.clock.setFixedTime(new Date('2026-12-20T13:00:00Z'));
  await applyReference(page, level, 1);
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('challenge-size')).toHaveAttribute('data-passed', 'false');
  await expect(page.getByTestId('challenge-speed')).toHaveAttribute('data-passed', 'true');
  await page.getByTestId('close-success-dialog').click();
  const bestSpeed = Number(await page.getByTestId('best-speed').getAttribute('data-steps'));
  expect(bestSpeed).toBeLessThan(firstSpeed);
  await expect(progress.getByTestId('best-size')).toHaveText(`${bestSize}/${sizeTarget}`);
  await expect(progress.getByTestId('best-speed')).toHaveAttribute('data-steps', String(bestSpeed));
  await expect(progress.getByTestId('best-speed')).toHaveAttribute('data-target', speedTarget!);
  const completionIcon = (await completionStatus.boundingBox())!;
  expect((await sizeStatus.boundingBox())!.x).toBeCloseTo(completionIcon.x, 0);
  expect((await speedStatus.boundingBox())!.x).toBeCloseTo(completionIcon.x, 0);

  await page.getByTestId('officezero-program-source').fill('INPUT');
  await page.getByTestId('officezero-program-apply').click();
  await page.getByTestId('run-program').click();
  await expect(page.getByTestId('failure-dialog')).toBeVisible();
  await expect(page.getByTestId('control-report').getByTestId('report-speed-test')).toHaveCount(0);
  await expect.poll(async () => (await readProfiles(page))[0].progress[level]).toEqual({
    completedAt: firstTime.valueOf(), sizePassed: true, speedPassed: true, bestSpeed, bestSize,
  });
  const [saved] = await readProfiles(page);
  const proofs = saved.proofs?.[level];
  expect(proofs?.size.steps).toBe(firstSpeed);
  expect(proofs?.speed.steps).toBe(bestSpeed);
  expect(proofs!.size.instructions.length).toBeLessThan(proofs!.speed.instructions.length);
  await page.reload();
  await expect(page.getByTestId('best-speed')).toHaveAttribute('data-steps', String(bestSpeed));
  await expect(progress.getByTestId('best-size')).toHaveText(`${bestSize}/${sizeTarget}`);
  await expect(progress).toHaveAttribute('data-completed-at', String(firstTime.valueOf()));
  await expect(progress).toHaveAttribute('data-size-passed', 'true');
  await expect(progress).toHaveAttribute('data-speed-passed', 'true');
  await expect(speedStatus).toHaveAttribute('data-passed', 'true');
  await expect(stars).toHaveCount(3);
  for (const star of await stars.all()) await expect(star).toHaveAttribute('fill', 'currentColor');

  const railToggle = page.getByTestId('toggle-level-rail');
  await railToggle.click();
  await expect(railToggle).toHaveAttribute('aria-expanded', 'false');
  await expect(entry.getByTestId('level-star-speed')).toBeVisible();
  const desktop = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 840 });
  for (const star of await stars.all()) await expect(star).toBeVisible();
  const ring = (await entry.getByTestId('level-number').boundingBox())!;
  const [completionStar, speedStar, sizeStar] = await Promise.all((await stars.all()).map((star) => star.boundingBox()));
  expect(completionStar!.x).toBeLessThan(speedStar!.x);
  expect(speedStar!.x).toBeLessThan(sizeStar!.x);
  expect(speedStar!.y).toBeGreaterThan(ring.y + ring.height / 2);
  await page.setViewportSize(desktop);
  await railToggle.click();

  const header = page.getByTestId('open-profiles');
  await header.click();
  await page.getByTestId('new-profile').click();
  await createPlayer(page, 'Fresh');
  await expect(page.getByTestId(`level-${level}`)).toBeDisabled();
  await expect(stars).toHaveCount(0);
  await expect(progress).toHaveAttribute('data-completed', 'false');
  await header.click();
  const cards = page.getByTestId('profile-card');
  await expect(cards.first().getByTestId('profile-highest-level')).toHaveAttribute('data-level-id', '01-the-intake-switch');
  const chips = /^profile-(highest-level|completed-date)$/;
  await expect(cards.first().getByTestId('profile-progress-chips').getByTestId(chips)).toHaveCount(1);
  await expect(cards.first().getByTestId('profile-completed-date')).toHaveCount(0);
  await expect(cards.last().getByTestId('profile-highest-level')).toHaveAttribute('data-level-id', '12-balance-makeover');
  await expect(cards.last().getByTestId('profile-progress-chips').getByTestId(chips)).toHaveCount(2);
  await expect(cards.last().getByTestId('profile-completed-date')).toHaveAttribute('data-level-id', level);
  await expect(cards.last().getByTestId('profile-completed-date')).toHaveAttribute('datetime', firstTime.toISOString());
  const formattedDate = new Intl.DateTimeFormat('de', { day: 'numeric', month: 'short', year: 'numeric' }).format(firstTime);
  await expect(cards.last().getByTestId('profile-completed-date')).toContainText(formattedDate);
  await page.getByTestId('select-profile').last().click();
  await expect(page.getByTestId('current-mission')).toHaveAttribute('data-level-id', level);
  await expect(progress).toHaveAttribute('data-completed-at', String(firstTime.valueOf()));

  await header.click();
  const download = page.waitForEvent('download');
  await page.getByTestId('export-profile').and(page.locator('[data-profile-name="Test"]')).click();
  await page.getByTestId('profile-import-file').setInputFiles(await (await download).path());
  await expect(page.getByTestId('profile-import-progress')).toHaveAttribute('data-completed-count', '1');
  await page.getByTestId('confirm-profile-import').click();
  await expect.poll(async () => {
    const imported = (await readProfiles(page)).find(({ name }) => name === 'Test (2)');
    return imported?.progress[level];
  }).toEqual(saved.progress[level]);
});

test('requires confirmation and updates other tabs only when their profile is deleted', { tag: '@sequential' }, async ({ page, context }) => {
  const levelId = '01-the-intake-switch';
  await seedProfile(page, {
    name: 'Mara',
    additionalNames: ['Toni'],
    selectedLevelId: levelId,
    preferences: { reducedMotion: true },
    programs: [{ id: 'program', levelId, instructions: [{ id: 'input', op: 'input' }], updatedAt: 1 }],
  });
  await page.goto('/');
  const second = await context.newPage();
  await second.goto(page.url());
  const header = page.getByTestId('open-profiles');
  const otherHeader = second.getByTestId('open-profiles');
  await expect(otherHeader).toHaveAttribute('data-profile-name', 'Mara');
  await expect(second.getByTestId('program-row')).toHaveCount(1);
  const selectorTab = await context.newPage();
  await selectorTab.goto(page.url());
  await expect(selectorTab.getByTestId('open-profiles')).toHaveAttribute('data-profile-name', 'Mara');

  await page.bringToFront();
  await header.click();
  await page.getByTestId('select-profile').and(page.locator('[data-profile-name="Toni"]')).click();
  await page.getByTestId('prologue-action').click();
  await expect(header).toHaveAttribute('data-profile-name', 'Toni');
  await expect(otherHeader).toHaveAttribute('data-profile-name', 'Mara');

  await header.click();
  const removeMara = page.getByTestId('delete-profile').and(page.locator('[data-profile-name="Mara"]'));
  await expect(removeMara.getByTestId('delete-profile-icon')).toBeVisible();
  await removeMara.click();
  await expect(page.getByTestId('cancel-profile-deletion')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(removeMara).toBeFocused();
  await expect(otherHeader).toHaveAttribute('data-profile-name', 'Mara');
  await removeMara.click();
  await page.getByTestId('confirm-profile-deletion').click();
  await expect(page.getByTestId('select-profile')).toHaveCount(1);
  await expect(second.getByTestId('profile-dialog')).toHaveAttribute('data-view', 'list');
  await expect(selectorTab.getByTestId('select-profile')).toHaveCount(1);
  await expect(second.getByTestId('program-editor')).toBeHidden();

  await second.bringToFront();
  await second.getByTestId('select-profile').click();
  await expect(otherHeader).toHaveAttribute('data-profile-name', 'Toni');
  await otherHeader.click();
  await second.getByTestId('delete-profile').click();
  await second.getByTestId('confirm-profile-deletion').click();
  for (const tab of [page, second, selectorTab]) {
    await expect(tab.getByTestId('welcome-screen')).toBeVisible();
    await expect(tab.getByTestId('profile-dialog')).toHaveCount(0);
    await expect(tab.getByTestId('program-editor')).toHaveCount(0);
  }
  expect(await readProfiles(page)).toEqual([]);
  expect(await page.evaluate(() => new Promise<number>((resolve, reject) => {
    const request = indexedDB.open('office-zero', 2);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const count = db.transaction('profilePrograms').objectStore('profilePrograms').count();
      count.onsuccess = () => { db.close(); resolve(count.result); };
      count.onerror = () => { db.close(); reject(count.error); };
    };
  }))).toBe(0);
});

test('pauses playback in the selector and discards a pending run on switch', { tag: '@sequential' }, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByTestId('start-game').click();
  await createPlayer(page, 'Mara');
  const header = page.getByTestId('open-profiles');
  await header.click();
  await page.getByTestId('new-profile').click();
  await createPlayer(page, 'Toni');
  await header.click();
  await page.getByTestId('select-profile').first().click();
  await applyReference(page, '01-the-intake-switch');

  const status = page.getByTestId('stage-status');
  await page.getByTestId('run-program').click();
  await expect(status).toHaveAttribute('data-status', 'running');
  await header.click();
  await expect(status).toHaveAttribute('data-status', 'paused');
  await page.keyboard.press('Escape');
  await expect(header).toBeFocused();
  await expect(status).toHaveAttribute('data-status', 'running');

  await header.click();
  await page.getByTestId('select-profile').last().click();
  await expect(header).toHaveAttribute('data-profile-name', 'Toni');
  await expect(status).toHaveAttribute('data-status', 'ready');
  await expect(page.getByTestId('program-row')).toHaveCount(0);
  expect((await readProfiles(page)).map(({ progress }) => progress)).toEqual([{}, {}]);
});

test('preserves an edit when a profile program write must be retried', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      if (this.name === 'profilePrograms' && !sessionStorage.getItem('test-program-write-failed')) {
        sessionStorage.setItem('test-program-write-failed', 'true');
        throw new DOMException('Test quota error', 'QuotaExceededError');
      }
      return put.apply(this, args);
    };
  });
  await page.goto('/');
  await page.getByTestId('start-game').click();
  await createPlayer(page, 'Mara');

  await page.getByTestId('command-input').click();
  await expect(page.getByTestId('profile-storage-error')).toBeVisible();
  await expect(page.getByTestId('program-row')).toHaveCount(1);
  await page.getByTestId('retry-profile-storage').click();
  await expect(page.getByTestId('profile-storage-error')).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('program-row')).toHaveCount(1);
});
