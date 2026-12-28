# PolicyLens

A private, local-only vault for health, life and travel insurance policies. Drop in a PDF, DOCX or TXT file (or paste text) and PolicyLens pulls out **coverage limits, exclusions, waiting periods and renewal dates** with transparent pattern rules. Every extracted item keeps its source excerpt and a confidence level, and you can edit it. Then compare policies side by side, run a checklist of the needs *you* choose, and export a standalone report.

PolicyLens uses no AI model, makes no network calls and gives no advice. It does not diagnose, rate or recommend anything.

![The policy vault](docs/images/02-vault.png)

## Features

- **Local parsing.** PDF.js reads PDFs, Mammoth reads DOCX, TXT/Markdown are read directly. Nothing is uploaded.
- **Transparent extraction.** 14 named rules (see the in-app “How it works” page and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)). Each field shows the rule that produced it, the source line, and a confidence of High, Medium or Low.
- **Review and edit.** Change any label or value, re-categorise an item, add items you found yourself, delete noise, or mark an item verified. Edited values re-derive their amount, duration or date. A source panel highlights the exact excerpt.
- **Policy vault.** Stored in `localStorage`. Search across names, insurers, limits, exclusions and excerpts. Filter by type, by items that need review, and by dates within 90 days. Sort by recent, name or next renewal.
- **Four fictitious sample policies** (two health, one life, one travel). Their dates are generated relative to today.
- **Comparison.** Two to four policies lined up by canonical item (annual limit, pre-existing waiting period, baggage and so on). Exclusions are matched by wording similarity. Differences and missing items are highlighted.
- **Coverage gap checklist.** You tick the needs that matter to you. For each policy, PolicyLens reports *found in extracted terms*, *mentioned in text only* or *not found in text*, and drafts neutral questions for the insurer. It never says what to buy.
- **Export.** A standalone HTML report (no scripts, no external requests, printable), a CSV with one row per item, and a JSON backup you can re-import.

| Review and edit | Compare |
| --- | --- |
| ![Reviewing extracted fields](docs/images/04-policy-review.png) | ![Policy comparison](docs/images/05-compare.png) |

| Checklist | Add a policy |
| --- | --- |
| ![Coverage gap checklist](docs/images/06-checklist.png) | ![Add a policy](docs/images/07-add.png) |

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

Open the app, choose **Load sample policies** on the empty vault, or go to **Add policy** and upload a file. The fixtures in `e2e/fixtures/` (PDF, DOCX, TXT) are ready to try.

The repository pins the public npm registry in `.npmrc`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run preview` | Serve the build on 127.0.0.1 |
| `npm run lint` | ESLint and `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright tests (builds the app and serves the production bundle on port 5177, so the Content-Security-Policy is exercised) |
| `npm run screenshots` | Regenerates `docs/images/` |
| `npm run fixtures` | Regenerates the PDF (prose and table), DOCX and TXT test fixtures (Python 3, standard library only) |

First-time Playwright setup: `npx playwright install chromium`.

## Tests

- **Unit (Vitest).** 133 tests covering money, duration and date parsing, every extraction rule (including the wordings found in two manual audits: table rows, Indian digit grouping, negated waiting periods, exclusion lead-ins), a golden test of 12 synthetic policy texts that catches extractor changes, editing, comparison units and durations, the checklist, search and filters, storage recovery from corrupt data, JSON import validation, the Content-Security-Policy meta tags, CSV formula-injection guarding and HTML report escaping.
- **End to end (Playwright).** Seven tests, each failing on any Content-Security-Policy violation: PDF, DOCX and TXT ingestion; a PDF benefit table read row by row; pasted text and unsupported-file errors; editing, saving and reload persistence; comparison with HTML, CSV and JSON export and a JSON round trip; the checklist; the How it works page fitting a 375px phone.

## Privacy

Files are read in the browser and never sent anywhere. The vault lives in this browser’s `localStorage`, so clearing site data erases it. Use the JSON backup to move it. The app has no analytics, accounts or remote fonts. `index.html` carries a Content-Security-Policy meta tag (`default-src 'none'`, scripts, workers, styles and images from the app’s own origin only, no connections elsewhere), and the exported HTML report carries one that blocks scripts and every request. A meta tag cannot set `frame-ancestors`, so framing protection would need a response header from whatever hosts the build.

## Important

PolicyLens can miss or misread terms. It is a reading aid, not insurance, medical or legal advice, and it recommends no product. Check every figure against your policy document and ask your insurer to confirm. See [docs/LIMITATIONS.md](docs/LIMITATIONS.md).

## Project layout

```
src/lib/        parsing, extraction rules, comparison, checklist, storage, exporters
src/views/      Vault, Add, Detail, Compare, Checklist, Export, Rules pages
src/components/ shared UI pieces
tests/          Vitest unit tests
e2e/            Playwright tests and fixtures
docs/           ARCHITECTURE.md, LIMITATIONS.md, screenshots
scripts/        fixture generator
```

## License

MIT. See [LICENSE](LICENSE).
