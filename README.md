<h1 align="center"><img src="static/office-zero-logo.png" alt="" width="48" height="48" /> Office Zero</h1>

<p align="center">
  <a href="https://github.com/bj-eberhardt/office-zero/releases/latest"><img src="https://img.shields.io/github/v/release/bj-eberhardt/office-zero?label=version&style=for-the-badge" alt="Latest release version" /></a>
  <img src="https://img.shields.io/badge/language-TypeScript-3178C6?logo=typescript&logoColor=white&style=for-the-badge" alt="Written in TypeScript" />
  <img src="https://img.shields.io/badge/framework-SvelteKit%203-FF3E00?logo=svelte&logoColor=white&style=for-the-badge" alt="Built with SvelteKit 3" />
  <img src="https://img.shields.io/badge/UI-Svelte%205-FF3E00?logo=svelte&logoColor=white&style=for-the-badge" alt="Built with Svelte 5" />
  <img src="https://img.shields.io/badge/rendering-PixiJS%208-E72264?style=for-the-badge" alt="Rendered with PixiJS 8" />
</p>
<p align="center"><strong><a href="#english-version">↓ Scroll for English version</a></strong> · <a href="#deutsch">Deutsch</a></p>

## Deutsch

<p align="center"><strong>Ein storybasiertes Programmier-Puzzlespiel, das in einem kleinen Büro spielt.</strong></p>
<p align="center"><a href="https://bj-eberhardt.github.io/office-zero/">Auf Deutsch spielen</a> · <a href="https://bj-eberhardt.github.io/office-zero/en/">Auf Englisch spielen</a></p>

Schreibe kurze Programme, um einem Büroangestellten bei der Verarbeitung von Paketen zu helfen. Hole Werte aus dem Eingang, bearbeite sie mit den Händen des Angestellten und den Speicherplätzen und sende die Ergebnisse an den Ausgang. Lerne Aufgabe für Aufgabe Anweisungen, Schleifen und bedingte Sprünge kennen und entdecke dabei die Geschichte des „Small Process Department“.

### Ein Blick ins Spiel

<table>
  <tr>
    <td width="33%" valign="top">
      <a href="docs/screenshots/welcome-en.png"><img src="docs/screenshots/welcome-en.png" width="400" alt="Startbildschirm von Office Zero mit dem Büroangestellten und Paketförderbändern" /></a><br />
      <strong>Arbeitsbeginn</strong><br />
      Lerne den Angestellten kennen und betritt das Büro.
    </td>
    <td width="33%" valign="top">
      <a href="docs/screenshots/gameplay-en.png"><img src="docs/screenshots/gameplay-en.png" width="400" alt="Programmieroberfläche von Office Zero mit einer Anweisungsliste und der Büroszene" /></a><br />
      <strong>Schreibe ein Programm</strong><br />
      Kombiniere Befehle und löse damit die Paketaufgaben.
    </td>
    <td width="33%" valign="top">
      <a href="docs/screenshots/story-en.png"><img src="docs/screenshots/story-en.png" width="400" alt="Illustrierte Story-Szene aus dem Small Process Department" /></a><br />
      <strong>Entdecke die Geschichte</strong><br />
      Begleite die Menschen und Pakete durch die Kampagne.
    </td>
  </tr>
</table>

*Die Screenshots zeigen die englische Spielversion.*

### Das erwartet dich

- Eine schrittweise aufgebaute Kampagne mit Büroszenen und einer eigenen Geschichte.
- Ein kleiner Befehlssatz für Ein- und Ausgabe, Speicher, Arithmetik, Schleifen und bedingte Sprünge.
- Aufgaben, die mit mehreren Eingabewerten getestet werden, mit optionalen Zielen für Programmlänge und Geschwindigkeit.
- Spielfortschritt und Programme direkt im Browser, ohne Backend; als PWA installierbar.

### ☕ Unterstütze dieses Projekt

Wenn dir Office Zero Spaß macht oder dir beim Programmierenlernen hilft, kannst du die Weiterentwicklung mit einem virtuellen Kaffee unterstützen. Vielen Dank!

<p align="center">
  <a href="https://www.buymeacoffee.com/bjeberhardt"><img src="https://img.shields.io/badge/Buy_me_a_coffee-FFBC49?style=for-the-badge&logo=buymeacoffee&logoColor=101D2D" alt="Buy me a coffee – Unterstütze Office Zero" /></a>
</p>

### Lokal starten

Voraussetzung sind Node.js und npm.

```bash
npm install
npm run dev
```

Öffne die lokale URL, die Vite ausgibt. Mit `/?debug=1` öffnest du das Entwicklungsfenster, schaltest alle Level frei und lädst standardmäßig die Referenzlösungen. Änderungen im Debug-Modus und der dort erzielte Spielfortschritt sind temporär.

### Entwickeln und testen

```bash
npm run check
npm test
```

Die End-to-End-Tests verwenden einen Debug-Produktionsbuild:

```bash
npm run build:debug
npm run test:e2e
```

So erzeugst du die oben verwendeten Screenshots neu:

```bash
npm run build:debug
npm run test:e2e:screenshots
```

Der Playwright-Test schreibt die drei Bilder nach `docs/screenshots/`. Prüfe und committe die aktualisierten Bilder, wenn sich das Aussehen der App ändert. Für einen HTML-Bericht führe `npm run test:e2e -- --reporter=html` und anschließend `npx playwright show-report` aus.

HTML- und JUnit-Berichte für Unit-Tests erzeugst du mit `npm run test:ci`. Die Berichte werden in `test-results/unit/` gespeichert; die Pull-Request-CI archiviert sie sieben Tage lang als Artefakt `unit-test-reports`.

### Build und Vorschau

```bash
npm run build
npm run preview
```

Veröffentliche ausschließlich den Inhalt von `build/`. Die Produktions-End-to-End-Tests prüfen die Deployment-Dateien auf Referenzprogramme, Debug-Markierungen und Source Maps:

```bash
npm run test:e2e:production
```

Das separate Build-Verzeichnis `build-debug/` enthält das Debug-Fenster und die Referenzlösungen und ist ausschließlich für die Entwicklung bestimmt.

### Inspiration und Quellenangaben

Die Grundidee ist offen von **Human Resource Machine** von Tomorrow Corporation inspiriert: Programmieraufgaben werden gelöst, indem ein Angestellter mit einem begrenzten Befehlssatz Eingangswerte verarbeitet und die richtigen Ausgangswerte erzeugt. Einige Aufgaben von Office Zero sind Adaptionen bestimmter Level aus Human Resource Machine; die Angaben zum ursprünglichen Spiel und den jeweiligen Leveln sind in den entsprechenden Leveldaten hinterlegt. Office Zero hat eine eigene Büroumgebung, Geschichte, Gestaltung und zusätzliche Rätselinhalte. Es ist ein unabhängiges, inoffizielles Projekt und steht weder in Verbindung mit Tomorrow Corporation noch wird es von dieser unterstützt.

---

## English version

<p align="center"><a href="#deutsch">↑ Zur deutschen Version</a></p>

<p align="center"><strong>A story-driven programming puzzle game set in a small office.</strong></p>
<p align="center"><a href="https://bj-eberhardt.github.io/office-zero/">Play in German</a> · <a href="https://bj-eberhardt.github.io/office-zero/en/">Play in English</a></p>

Write short programs to help an office worker process packages. Pick values up from the inbox, use the worker's hands and memory slots to manipulate them, and send the results to the outbox. Learn instructions, loops and conditional jumps one assignment at a time, while uncovering the story of the Small Process Department.

### A peek inside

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

### What to expect

- A gradual campaign with office scenes and original story content.
- A small instruction set for input/output, memory, arithmetic, loops and conditional jumps.
- Assignments tested against multiple inputs, with optional program-size and speed goals.
- Browser-based progress and programs, with no backend; installable as a PWA.

### ☕ Support this project

If you enjoy playing Office Zero or find it helpful for learning programming, you can support its continued development by buying me a virtual coffee. Thank you!

<p align="center">
  <a href="https://www.buymeacoffee.com/bjeberhardt"><img src="https://img.shields.io/badge/Buy_me_a_coffee-FFBC49?style=for-the-badge&logo=buymeacoffee&logoColor=101D2D" alt="Buy me a coffee" /></a>
</p>

### Run locally

Requires Node.js and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Add `/?debug=1` to open the development panel, unlock all levels and load reference solutions by default. Debug edits and completion progress are temporary.

### Develop and test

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

### Build and preview

```bash
npm run build
npm run preview
```

Deploy only the contents of `build/`. Production end-to-end tests check the deployment files for reference programs, debug markers and source maps:

```bash
npm run test:e2e:production
```

The separate `build-debug/` output includes the debug panel and reference solutions and is for development only.

### Inspiration and attribution

The central idea is openly inspired by **Human Resource Machine** by Tomorrow Corporation: solving programming puzzles by directing a worker to process inbox values and produce the right outbox values with a limited instruction set. A number of Office Zero's puzzles are adaptations of specific Human Resource Machine levels; their source game and level references are recorded in the corresponding level data. Office Zero has its own office setting, story, presentation, and additional puzzle content. It is an independent, unofficial project and is not affiliated with or endorsed by Tomorrow Corporation.
