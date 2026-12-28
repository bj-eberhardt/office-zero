import { expect, test, type Page } from '@playwright/test';
import { mkdir, mkdtempDisposable, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import packageInfo from '../package.json' with { type: 'json' };
import catalog from '../src/lib/debug/reference-programs.json' with { type: 'json' };
import debugDe from '../src/lib/debug/locales/de.json' with { type: 'json' };
import debugEn from '../src/lib/debug/locales/en.json' with { type: 'json' };
import translationExpectations from './fixtures/translation-expectations.json' with { type: 'json' };

const catalogFilename = 'reference-programs.json';
const debugMarkers = [
  'debug-mode',
  'debug-panel',
  'debug-apply-solution',
  'debug-apply-speed-solution',
  'debug-reset-profile',
  'debug-unlock-all',
  'office-zero-debug-',
  'createDebugSession',
  'getInitialInstructions',
  'initialInstructions',
  'progress.debugTitle',
  debugDe.progressTitle,
  debugEn.progressTitle,
  debugDe.error,
  debugEn.error,
];
const referenceSources = Object.values(catalog).flat().flatMap((source) => {
  const lf = source.replaceAll('\r\n', '\n');
  const crlf = lf.replaceAll('\n', '\r\n');
  return [lf, crlf, JSON.stringify(lf).slice(1, -1), JSON.stringify(crlf).slice(1, -1)];
});
const uuidFallback = /crypto\.getRandomValues\(\s*new Uint8Array\(16\)\s*\)/;
const sourceMapDirective = /(?:\/\/[#@]|\/\*[#@])\s*sourceMappingURL\s*=/;

async function verifyBuild(directory: string) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  for (const filename of ['index.html', 'service-worker.js']) {
    if (!entries.some((entry) => entry.parentPath === directory && entry.name === filename && entry.isFile())) {
      throw new Error(`Missing ${filename} in the build output.`);
    }
  }

  for (const entry of entries) {
    if (entry.isDirectory()) continue;

    const path = join(entry.parentPath, entry.name);
    const file = relative(directory, path).split(sep).join('/');
    if (!entry.isFile()) throw new Error(`Expected a regular file at ${file}.`);

    const filename = entry.name.toLowerCase();
    if (filename.endsWith('.map')) throw new Error(`Found a source map in ${file}.`);

    const contents = await readFile(path, 'utf8');
    if (filename === catalogFilename || contents.includes(catalogFilename)) {
      throw new Error(`Found a reference catalog in ${file}.`);
    }
    if (sourceMapDirective.test(contents)) throw new Error(`Found a source map directive in ${file}.`);
    if (uuidFallback.test(contents)) throw new Error(`Found a UUID fallback in ${file}.`);
    if (debugMarkers.some((marker) => contents.includes(marker))) throw new Error(`Found a debug marker in ${file}.`);
    if (referenceSources.some((source) => contents.includes(source))) {
      throw new Error(`Found a reference program in ${file}.`);
    }
  }
}

test('keeps reference programs, debug tools and source maps out of the production files', { tag: '@release' }, async () => {
  await verifyBuild(resolve('build'));
});

const reference = catalog['01-the-intake-switch'][0];
for (const { file, contents, finding } of [
  { file: 'assets/example.txt', contents: reference.replaceAll('\n', '\r\n'), finding: 'reference program' },
  { file: 'assets/bundle.js', contents: JSON.stringify(reference), finding: 'reference program' },
  { file: 'assets/reference-programs.json', contents: '{}', finding: 'reference catalog' },
  { file: 'assets/bundle.js.map', contents: '{}', finding: 'source map' },
  { file: 'service-worker.js', contents: '//# sourceMappingURL=data:application/json;base64,e30=', finding: 'source map directive' },
  { file: 'assets/id.js', contents: 'const bytes = crypto.getRandomValues(new Uint8Array(16));', finding: 'UUID fallback' },
  { file: 'assets/debug.js', contents: 'const panel = "debug-panel";', finding: 'debug marker' },
]) {
  test(`detects a ${finding} in ${file}`, async () => {
    await using fixture = await mkdtempDisposable(join(tmpdir(), 'office-zero-build-'));
    const path = join(fixture.path, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(join(fixture.path, 'index.html'), '<!doctype html><title>Office Zero</title>');
    await writeFile(join(fixture.path, 'service-worker.js'), '// Service worker');
    await writeFile(path, contents);

    await expect(verifyBuild(fixture.path)).rejects.toThrow(`Found a ${finding} in ${file}.`);
  });
}

async function startCampaign(page: Page) {
  await page.getByTestId('start-game').click();
  await page.getByTestId('profile-language-de').check();
  await page.getByTestId('profile-name').fill('Test');
  await page.getByTestId('create-profile').click();
  await page.getByTestId('prologue-action').click();
  await page.getByTestId('walkthrough-invitation').getByTestId('walkthrough-skip').click();
  await page.getByTestId('close-command-intro').click();
}

test('ignores the debug query parameter in production', async ({ page }) => {
  await page.goto('/?debug=1');
  await startCampaign(page);
  await expect(page.getByTestId('debug-mode')).toHaveCount(0);
  await expect(page.getByTestId('program-row')).toHaveCount(0);
  await expect(page.getByTestId('level-45-sorting-central')).toBeDisabled();
});

test('serves both language manifests offline under the same app identity', async ({ context, page }) => {
  await page.goto('/');
  await startCampaign(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  const manifests = await page.evaluate(async () => {
    const responses = await Promise.all(['/manifest.webmanifest', '/manifest.en.webmanifest'].map((path) => fetch(path)));
    return Promise.all(responses.map((response) => response.json()));
  });

  expect(manifests).toMatchObject([
    { lang: 'de', start_url: './', icons: [{ src: './icon.svg' }], name: translationExpectations.de.title },
    { lang: 'en', id: './', start_url: './en/', icons: [{ src: './icon.svg' }], name: translationExpectations.en.title },
  ]);
  await page.getByTestId('toggle-language').click();
  await expect(page.getByTestId('app-manifest')).toHaveAttribute('href', '/manifest.en.webmanifest');
  await expect(page).toHaveTitle(translationExpectations.en.title);
  await page.reload();
  await expect(page.getByTestId('app')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('toggle-language')).toBeVisible();
});

for (const language of ['de', 'en'] as const) {
  const path = language === 'de' ? '/' : '/en/';
  test(`renders ${language} game content before JavaScript`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
    await page.goto(path);
    await expect(page).toHaveTitle(translationExpectations[language].title);
    await expect(page.getByTestId('welcome-screen')).toBeVisible();
    await expect(page.getByTestId('welcome-introduction')).toBeVisible();
    await expect(page.getByTestId('welcome-command-input')).toBeVisible();
    await expect(page.getByTestId('welcome-command-output')).toBeVisible();
    await expect(page.getByTestId('profile-dialog')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.lang)).toBe(language);
    await expect(page.getByTestId('toggle-language')).toHaveJSProperty('href', new URL(language === 'de' ? '/en/' : '/', page.url()).href);
    await expect(page.getByTestId('app')).toHaveAttribute('lang', language);
    await expect(page.getByTestId('page-description')).toHaveAttribute('content', translationExpectations[language].description);
    const schema = JSON.parse(await page.getByTestId('game-schema').textContent() ?? '');
    expect(schema).toMatchObject({ '@type': ['VideoGame', 'WebApplication'], inLanguage: language });
    await page.close();
  });
}

test('switches language in history without losing edits', async ({ page }) => {
  await page.goto('/?source=test');
  await startCampaign(page);
  await page.getByTestId('command-input').click();
  await page.getByTestId('toggle-language').click();
  await expect(page).toHaveURL('/en/?source=test');
  await page.goBack();
  await expect(page.getByTestId('app')).toHaveAttribute('lang', 'de');
  await page.goForward();
  await expect(page.getByTestId('app')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('program-row')).toHaveCount(1);
  await page.goto('/');
  await expect(page).toHaveURL('/en/');
});

test('preloads privacy and gives feedback while its first navigation is pending', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, serviceWorkers: 'block' });
  const privacy = await readFile('build/datenschutz/index.html', 'utf8');
  const styles = [...privacy.matchAll(/href="[^"]*\/([^"/]+\.css)"/g)];
  const privacyCss = styles.at(-1)?.[1];
  expect(privacyCss).toBeTruthy();
  const { promise, resolve: release } = Promise.withResolvers<void>();
  const requested = page.waitForRequest('**/' + privacyCss, { timeout: 5000 });
  await page.route('**/' + privacyCss, async route => {
    await promise;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('start-game').waitFor();
    await requested;
    await page.getByTestId('privacy-link').click({ noWaitAfter: true });
    await expect(page.getByTestId('privacy-loading')).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByTestId('privacy-page')).toBeVisible();
  await page.close();
});

test('shows the installed release version in the footer on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');

  const version = page.getByTestId('app-version');
  await expect(version).toHaveText(`v${packageInfo.version}`);
  await startCampaign(page);

  await version.scrollIntoViewIfNeeded();
  await expect(version).toBeInViewport({ ratio: 1 });
  await expect(version).toHaveText(`v${packageInfo.version}`);
  const privacy = page.getByTestId('privacy-link');
  await expect(privacy).toBeInViewport({ ratio: 1 });
  const link = (await privacy.boundingBox())!;
  const label = (await version.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(link.x + link.width / 2).toBeCloseTo(viewport.width / 2, 0);
  expect(viewport.width - label.x - label.width).toBeLessThanOrEqual(16);
  expect(viewport.height - label.y - label.height).toBeLessThanOrEqual(8);
});

test('opens both privacy pages offline and preserves the game language', async ({ context, page }) => {
  const externalRequests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== '127.0.0.1') externalRequests.push(url.href);
  });
  await page.goto('/');
  await startCampaign(page);
  const footer = page.getByTestId('privacy-link');
  await expect(footer).toHaveText('Datenschutz');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);

  await footer.click();
  await expect(page).toHaveURL(/\/datenschutz\/$/);
  await expect(page.getByTestId('privacy-page')).toHaveAttribute('lang', 'de');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByTestId('privacy-language').click();
  await expect(page).toHaveURL(/\/privacy\/$/);
  await page.reload();
  await expect(page.getByTestId('privacy-page')).toHaveAttribute('lang', 'en');
  await expect(page.getByTestId('privacy-back')).toHaveJSProperty('href', new URL('/en/', page.url()).href);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByTestId('privacy-back').click();
  await expect(footer).toHaveText('Datenschutz');
  await page.reload();
  await expect(footer).toHaveText('Datenschutz');
  await page.getByTestId('toggle-language').click();
  await expect(footer).toHaveText('Privacy');
  await footer.click();
  await expect(page.getByTestId('privacy-page')).toHaveAttribute('lang', 'en');
  expect(externalRequests).toEqual([]);
});

test('plays a story voice from the production cache offline', async ({ context, page }) => {
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      document.documentElement.dataset.storyVoicePlayed = 'true';
    };
  });
  await page.goto('/');
  await startCampaign(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.getByTestId('open-campaign-prologue').click();
  await expect(page.getByTestId('campaign-prologue').getByTestId('story-line')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.storyVoicePlayed)).toBe('true');
});

test('applies the selected language and keeps one editable workflow per level', async ({ page }) => {
  await page.goto('/');
  await startCampaign(page);
  const editor = page.getByTestId('program-editor');
  const rows = editor.getByTestId('program-row');
  const languageToggle = page.getByTestId('toggle-language');
  const programSourceLabel = page.getByTestId('program-source-label');
  const sourceError = page.getByTestId('officezero-program-source-error');
  const officeScene = page.getByTestId('office-scene-label');
  const { de, en } = translationExpectations;

  await expect(editor).toBeVisible();
  await expect(editor.getByTestId('program-name')).toHaveCount(0);
  await expect(editor.getByTestId('new-program-variant')).toHaveCount(0);
  await editor.getByTestId('command-input').click();
  await editor.getByTestId('command-output').click();

  await expect(page).toHaveTitle(de.title);
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('de');
  await expect(page.getByTestId('page-description')).toHaveAttribute('content', de.description);
  await expect(page.getByTestId('app-manifest')).toHaveJSProperty('href', new URL('/manifest.webmanifest', page.url()).href);
  await expect.poll(() => officeScene.getAttribute('aria-label')).toContain(de.officeLabelPrefix);
  await expect(languageToggle).toHaveText('EN');
  await expect(languageToggle.getByTestId('language-flag')).toHaveAttribute('data-language', 'en');
  await page.getByTestId('control-report-toggle').click();
  await expect(programSourceLabel).toHaveText(de.programSourceLabel);
  await page.getByTestId('officezero-program-source').fill('INPUT\nUNKNOWN');
  await page.getByTestId('officezero-program-apply').click();
  await expect(sourceError).toHaveText(de.unknownSourceToken);

  await languageToggle.click();

  await expect(page).toHaveTitle(en.title);
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('en');
  await expect(page.getByTestId('page-description')).toHaveAttribute('content', en.description);
  await expect(page.getByTestId('app-manifest')).toHaveAttribute('href', '/manifest.en.webmanifest');
  await expect.poll(() => officeScene.getAttribute('aria-label')).toContain(en.officeLabelPrefix);
  await expect(languageToggle).toHaveText('DE');
  await expect(languageToggle.getByTestId('language-flag')).toHaveAttribute('data-language', 'de');
  await expect(programSourceLabel).toHaveText(en.programSourceLabel);
  await expect(sourceError).toHaveText(en.unknownSourceToken);
  await languageToggle.click();
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('de');
  await expect(languageToggle).toHaveText('EN');
  await expect(languageToggle.getByTestId('language-flag')).toHaveAttribute('data-language', 'en');
  await languageToggle.click();
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('en');
  await expect(languageToggle).toHaveText('DE');
  await expect(languageToggle.getByTestId('language-flag')).toHaveAttribute('data-language', 'de');

  await page.reload();

  await expect(page).toHaveTitle(en.title);
  await expect.poll(() => page.evaluate(() => document.documentElement.lang)).toBe('en');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toHaveAttribute('data-op', 'input');
  await expect(rows.nth(1)).toHaveAttribute('data-op', 'output');

  await editor.getByTestId('clear-program').click();
  await expect(rows).toHaveCount(0);
  await editor.getByTestId('program-undo').click();
  await expect(rows).toHaveCount(2);
});
