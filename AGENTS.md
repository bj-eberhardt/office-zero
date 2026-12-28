# Agent guide

## Project

Office Zero is a backend-free SvelteKit game and static PWA. Players build programs from commands to solve visual programming puzzles. The user interface is bilingual (German/English); levels and programs are processed and stored locally in the browser.

## Architecture

- `src/routes/`: SvelteKit entry points and app shell. `+page.svelte` connects levels, the interpreter, editor, and presentation.
- `src/lib/core/`: typed game engine. `interpreter.ts` executes programs deterministically; `types.ts` defines commands, levels, machine state, and events.
- `src/lib/components/`: Svelte components. `ProgramEditor.svelte` is the HTML-based, keyboard-accessible editor; `PixiOffice.svelte` renders the office scene.
- `src/lib/content/`: JSON levels in `levels/`, level access and validation, and UI and story translation catalogs in `locales/`.
- `src/lib/persistence/`: IndexedDB storage for profiles, progress, preferences, and programs; profile transfer and solution proofs also live here. TXT import and export use the commands from `src/lib/core/`.
- `src/lib/audio.ts`, `src/lib/storyVoices.ts`, and `src/service-worker.ts`: sound effects, generated story voices, and the PWA service worker.
- `src/app.css`: global styles.
- `tests/`: Playwright end-to-end tests. Unit tests live alongside the modules they test, for example `src/lib/core/interpreter.test.ts`.
- `.github/workflows/`: pull request checks, releases, and GitHub Pages deployment.

Keep game rules in `core`, level content in level JSON files, UI and story translations in `content/locales/`, and browser storage in `persistence`.

The app is static and backend-free. During installation, the service worker caches immutable app files, static assets, and prerendered pages. Changes to cache scope or caching strategy must account for first visits, version updates, and offline use. `OfficeScene.svelte` already loads `PixiOffice.svelte` dynamically; preserve existing lazy loading and base further optimizations on production build and browser measurements.

## Technologies

- TypeScript with strict type checking
- Svelte 5 and SvelteKit
- Vite, the static adapter, and a service worker
- PixiJS for the office scene; GSAP for animation
- Vitest for unit tests and Playwright for browser/end-to-end tests
- npm as the package manager; commit `package-lock.json`

## Workflow

Work test-first: write or update a test that describes the desired behavior, run it, then implement the smallest suitable change. Run the tests again after the change. Add unit tests for game rules, data validation, and other logic that can be tested in isolation; use Playwright for important UI flows.

### Test selectors

Prefer explicit, stable `data-testid` attributes in Playwright for interactions and functional flows, for example `page.getByTestId('run-program')`. New test IDs must not depend on translations or styling. Semantic selectors such as roles and accessible names are appropriate when a test explicitly checks accessibility or accessible labels. Assert or select visible text only when the test explicitly covers wording or translation. CSS classes are not stable test selectors.

Check functional content independently of the language. Use stable level IDs, command codes, status values, and dynamic numbers in `data-*` attributes. For localized messages, use an i18n reference or message ID in `data-message-id` where practical. Assert translated wording only in tests whose purpose is to verify the translation itself.

Accessibility still matters: use appropriate native HTML elements, labels, and ARIA attributes for users and assistive technologies. These properties are not test selectors by default.

### Visual documentation

When a change affects the app's design or visual presentation, regenerate and update the screenshots referenced by `README.md`. Run `npm run build:debug` followed by `npm run test:e2e:screenshots`, review the generated images in `docs/screenshots/`, and include any updated screenshots in the change.

## Commands

```bash
npm install
npm run dev
npm test              # Run unit tests once
npm run test:ci       # Run unit tests and write HTML/JUnit reports to test-results/unit/
npm run test:watch    # Run unit tests in watch mode
npm run check         # Check Svelte and TypeScript
npm run build         # Build for production
npm run preview       # Preview the production build locally
```

Playwright end-to-end tests do not build the required app themselves. For debug E2E tests, run `npm run build:debug` first, then `npm run test:e2e`; for production E2E tests, run `npm run build` first, then `npm run test:e2e:production`. To regenerate the README screenshots, run `npm run build:debug` followed by `npm run test:e2e:screenshots`. The Playwright configuration runs regular debug browser tests with two workers and moves `office-worker.spec.ts` and `@sequential` tests to a single sequential worker.

For a change, run at least the relevant test and `npm run check`. Also run `npm run build` for changes to the build, routing, or PWA behavior; for changes to important user flows, run the appropriate debug or production E2E suite.

## GitHub Actions

The workflows are the source of truth for automated checks and releases:

- `.github/workflows/pr-ci.yml` runs when pull requests are opened, synchronized, reopened, or marked ready for review. Non-draft PRs run `npm run check` and `npm test`. Chromium E2E checks also run against debug and production builds; production tests use one worker. Playwright reports and results are uploaded as artifacts for seven days, including on failure.
- `.github/workflows/release.yml` runs on pushes to `master`. Using Node `26.5.0` and `npm ci`, it increments the minor version, creates the production build with the GitHub Pages base URL, and packages the deployable files as a release ZIP. The version commit and tag are published atomically unless a newer push to `master` arrives during the build. The workflow then creates the GitHub release and deploys the same build to GitHub Pages.
- Release publication requires GitHub Actions write permissions for repository contents, rules that allow pushes to `master` and `v*` tags, and the approved `github-pages` environment. Setup instructions are in the README under “GitHub Pages and releases.” Do not introduce separate release versioning or deployment steps without updating the release workflow and versioning convention together.

## Conventions

- Read and write project text files explicitly as UTF-8. Windows PowerShell can misread UTF-8 files without a BOM as Windows-1252, turning `↺` into `â†º`. Prefer `apply_patch` for targeted edits. When using PowerShell, read with `Get-Content -Raw -Encoding UTF8` and preserve the original BOM and line endings when writing. Check the diff for corrupted symbols, separators, and umlauts before finishing.

- Reuse existing TypeScript types and modules; `#lib` is the alias for `src/lib`.
- Keep level definitions and schema changes consistent with `validateLevel` and the level JSON files.
- Add new UI messages to both JSON catalogs and resolve them by key with `content/i18n.ts`. Debug messages use the catalogs in `src/lib/debug/locales/`.
- Keep the editor accessible and operable as HTML; use PixiJS only for visual stage rendering.
- Keep changes small and focused; protect existing behavior with relevant tests.
- Use English for identifiers, test names, and technical comments. Keep German test strings in JSON fixtures when a test needs to verify exact copy.
- Name Svelte components in PascalCase, other TypeScript files and functions in `camelCase`, and types and interfaces in `PascalCase`. Prefer descriptive, consistent names and avoid abbreviations unless they are widely used.
- Follow existing formatting and local code patterns. Use single quotes, semicolons, and trailing commas in multiline structures, as in the existing TypeScript code.
- Keep TypeScript strict and typed: avoid `any`, narrow unknown values before using them, and reuse or extend existing types.
- Do not silently swallow errors or return invalid values as successful results. Handle errors explicitly and report them clearly to the caller or user.
- Keep components focused on a clear UI responsibility, but do not create a component for a trivial single element. Check existing components and functions before extracting; extract when UI or behavior is independently useful, reusable, or substantially easier to test.
- Do not duplicate shared logic. Put reusable, UI-independent rules in suitable `src/lib` modules; components should call that logic rather than reimplement it.
- Use browser APIs such as `window`, `document`, `localStorage`, and `indexedDB` only in browser-side code. Initialize them in `onMount` when appropriate, and reliably clean up listeners, timers, and animations when components are destroyed.
- Prefer semantic HTML and native controls. Consider keyboard operation, visible focus states, labels, sufficient contrast, and reduced motion. Provide accessible information for PixiJS canvases.
- Keep tests independent and deterministic: do not rely on random order, real networks, or uncontrolled time. Isolate external or browser-dependent effects in unit tests.

## Test style

Write each test using **Given / When / Then**:

1. **Given**: Set up the state, inputs, and required dependencies.
2. **When**: Perform exactly the action being tested.
3. **Then**: Check the observable result and relevant side effects.

Use clearly named `describe` and `it` blocks in unit tests to describe behavior, not implementation details. Keep Arrange/Act/Assert recognizable. In longer tests, use concise English `// Given`, `// When`, and `// Then` comments rather than over-commenting. In short tests, the code structure may make the three phases clear without comments.

Unit tests check rules and edge cases without a browser. Playwright tests check important user flows in a real browser. Each E2E test must start from stable conditions and verify its expected UI results; it must not depend on a previous test. Prefer `data-testid` selectors as described in “Test selectors”; semantic selectors are suitable for explicit accessibility checks.
