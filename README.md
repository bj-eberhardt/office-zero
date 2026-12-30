<h1 align="center"><img src="static/office-zero-logo.png" alt="" width="48" height="48" /> Office Zero</h1>

<p align="center">
  <a href="https://github.com/bj-eberhardt/office-zero/releases/latest"><img src="https://img.shields.io/github/v/release/bj-eberhardt/office-zero?label=version&style=for-the-badge" alt="Latest release version" /></a>
  <img src="https://img.shields.io/badge/language-TypeScript-3178C6?logo=typescript&logoColor=white&style=for-the-badge" alt="Written in TypeScript" />
  <img src="https://img.shields.io/badge/framework-SvelteKit%203-FF3E00?logo=svelte&logoColor=white&style=for-the-badge" alt="Built with SvelteKit 3" />
  <img src="https://img.shields.io/badge/UI-Svelte%205-FF3E00?logo=svelte&logoColor=white&style=for-the-badge" alt="Built with Svelte 5" />
  <img src="https://img.shields.io/badge/rendering-PixiJS%208-E72264?style=for-the-badge" alt="Rendered with PixiJS 8" />
</p>
<p align="center"><strong>A story-driven programming puzzle game set in a small office.</strong></p>
<p align="center"><a href="https://bj-eberhardt.github.io/office-zero/">Play in German</a> · <a href="https://bj-eberhardt.github.io/office-zero/en/">Play in English</a></p>

Write short programs to help an office worker process packages. Pick values up from the inbox, use the worker's hands and memory slots to manipulate them, and send the results to the outbox. Learn instructions, loops and conditional jumps one assignment at a time, while uncovering the story of the Small Process Department.

## A peek inside

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/screenshots/welcome-en.png"><img src="docs/screenshots/welcome-en.png" width="400" alt="Office Zero welcome screen with the office worker and package conveyors" /></a><br />
      <strong>Clock in</strong><br />
      Meet the worker and step into the office.
    </td>
    <td width="33%" valign="top">
      <a href="docs/screenshots/gameplay-en.png"><img src="docs/screenshots/gameplay-en.png" width="400" alt="Office Zero programming workspace with an instruction list and office stage" /></a><br />
      <strong>Write a program</strong><br />
      Combine commands and run them against package puzzles.
    </td>
    <td width="33%" valign="top">
      <a href="docs/screenshots/story-en.png"><img src="docs/screenshots/story-en.png" width="400" alt="An illustrated story scene from the Small Process Department" /></a><br />
      <strong>Uncover the story</strong><br />
      Follow the people and packages through the campaign.
    </td>
  </tr>
</table>

## What to expect

- A gradual campaign with office scenes and original story content.
- A small instruction set for input/output, memory, arithmetic, loops and conditional jumps.
- Assignments tested against multiple inputs, with optional program-size and speed goals.
- Browser-based progress and programs, with no backend; installable as a PWA.

## ☕ Support this project | Unterstütze dieses Projekt

If you enjoy playing Office Zero or find it helpful for learning programming, you can support its continued development by buying me a virtual coffee. Thank you!

Wenn dir Office Zero Spaß macht oder dir beim Programmierenlernen hilft, kannst du die Weiterentwicklung mit einem virtuellen Kaffee unterstützen. Vielen Dank!

<p align="center">
  <a href="https://www.buymeacoffee.com/bjeberhardt"><img src="https://img.shields.io/badge/Buy_me_a_coffee-FFBC49?style=for-the-badge&logo=buymeacoffee&logoColor=101D2D" alt="Buy me a coffee" /></a>
</p>

## Run locally

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Add `/?debug=1` to open the development panel, unlock all levels and load reference solutions by default. Debug edits and completion progress are temporary.

## Develop and test

```bash
npm run check
npm test
```

The end-to-end tests use a debug production build:

```bash
npm run build:debug
npm run test:e2e
```

To regenerate the screenshots used above:

```bash
npm run build:debug
npm run test:e2e:screenshots
```

The Playwright test writes the three images to `docs/screenshots/`. Review and commit updated images when the app's appearance changes. For an HTML report, run `npm run test:e2e -- --reporter=html` and then `npx playwright show-report`.

To generate HTML and JUnit reports for unit tests, run `npm run test:ci`. Reports are written to `test-results/unit/`; pull request CI archives them as the `unit-test-reports` artifact for seven days.

## Build and preview

```bash
npm run build
npm run preview
```

Deploy only the contents of `build/`. Production end-to-end tests check the deployment files for reference programs, debug markers and source maps:

```bash
npm run test:e2e:production
```

The separate `build-debug/` output includes the debug panel and reference solutions and is for development only.

## Inspiration and attribution

The central idea is openly inspired by **Human Resource Machine** by Tomorrow Corporation: solving programming puzzles by directing a worker to process inbox values and produce the right outbox values with a limited instruction set. A number of Office Zero's puzzles are adaptations of specific Human Resource Machine levels; their source game and level references are recorded in the corresponding level data. Office Zero has its own office setting, story, presentation, and additional puzzle content. It is an independent, unofficial project and is not affiliated with or endorsed by Tomorrow Corporation.
