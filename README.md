<h1><img src="static/office-zero-logo.png" alt="" width="48" height="48" /> Office Zero</h1>

Office Zero is a story-driven programming puzzle game set in a small office. Write short programs to help the office worker process packages: take values from the inbox, use the worker's hands and memory slots to manipulate them, and send the required results to the outbox. The machine understands instructions for input and output, memory, arithmetic, loops, and conditional jumps. Run your program step by step or watch it play through, then refine it until it passes the level's tests.

The campaign introduces new instructions and challenges gradually, with a narrative told through office scenes. Levels check programs against multiple inputs, and some also challenge you to improve program size or execution speed. Progress and programs are saved in the browser; the game runs without a backend and can be installed as a PWA.

## Inspiration and attribution

The central idea is openly inspired by **Human Resource Machine** by Tomorrow Corporation: solving programming puzzles by directing a worker to process inbox values and produce the right outbox values with a limited instruction set. A number of Office Zero's puzzles are adaptations of specific Human Resource Machine levels; their source game and level references are recorded in the corresponding level data. Office Zero has its own office setting, story, presentation, and additional puzzle content. It is an independent, unofficial project and is not affiliated with or endorsed by Tomorrow Corporation.

## Development

### Requirements

- Node.js and npm

### Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Add `/?debug=1` to the URL to open the development panel, which unlocks all levels and loads reference solutions by default. Debug edits and completion progress are temporary.

### Checks and tests

```bash
npm run check
npm test
```

To generate HTML and JUnit reports for the unit tests:

```bash
npm run test:ci
```

The reports are written to `test-results/unit/`. Pull request CI archives them as the `unit-test-reports` artifact for seven days.

The end-to-end tests use a debug production build. Build it first, then run the tests:

```bash
npm run build:debug
npm run test:e2e
```

To generate and open a Playwright HTML report:

```bash
npm run test:e2e -- --reporter=html
npx playwright show-report
```

The report is written to `playwright-report/`. You can also use `npx playwright show-report` after running the production end-to-end tests with `--reporter=html`.

To test the deployable production build instead:

```bash
npm run build
npm run test:e2e:production
```

### Build and preview

```bash
npm run build
npm run preview
```

Deploy only the contents of `build/`. The production tests check the deployment files for reference programs, debug markers and source maps. The separate `build-debug/` output includes the debug panel and reference solutions and is for development only.

### GitHub Pages and releases

The release workflow uses the GitHub Pages base URL for canonical links, language alternates, social previews and `sitemap.xml`. For another canonical host, set `PUBLIC_SITE_URL` to the full public URL including the project path before running `npm run build`. Builds without this variable omit the sitemap and absolute metadata. The release ZIP points search engines back to Pages.

New visitors start in German at `/` and English at `/en/`. Returning players resume in their saved profile language.

1. In **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
2. Enable GitHub Actions and allow the workflow's `GITHUB_TOKEN` to write repository contents. Check that branch and tag rules permit the bot to push version commits to `master` and create `v*` tags. Allow deployments from `master` in the `github-pages` environment.
3. Push the workflow to `master`. Each push starts a release build. If a newer push arrives before publication, the newer revision takes precedence. PR checks run separately.

The workflow increments the minor version in both npm files, builds once, then pushes the version commit and tag together. The first release from `0.1.0` is `v0.2.0`. The built-in token prevents the version push from triggering another release.

Pages serves the same files as the release archive `office-zero-<version>-<short-sha>.zip`. The SHA identifies the version commit. The archive contains `index.html` and the other production files directly at its root. Extract it into your web root and serve it over HTTP on localhost or HTTPS on a web host. Use a trailing slash for the site URL, for example `https://<owner>.github.io/<repo>/`.
