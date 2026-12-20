# Architecture

PolicyLens is a single-page React + TypeScript app built with Vite. There is no backend. All logic that matters lives in `src/lib/` as pure functions, so it is unit-tested without a browser.

```
file / pasted text
      │  fileText.ts   PDF.js · Mammoth · plain text   (browser only)
      ▼
   raw text ──► extract.ts  segment → apply rules → PolicyField[]
                    │            ▲
                    │            └── rules.ts (patterns + rule catalogue)
                    ▼
                 Policy  ──► storage.ts ──► localStorage
                    │
      ┌─────────────┼─────────────┬───────────────┐
      ▼             ▼             ▼               ▼
  vault.ts      compare.ts   checklist.ts    exporters.ts
 search/filter  line up      needs → status   HTML · CSV · JSON
                items        + questions
```

## Data model (`types.ts`)

A `Policy` holds metadata (name, insurer, type, policy number), the full `rawText`, and a list of `PolicyField`s.

A `PolicyField` has a `category` (`limit`, `exclusion`, `waiting`, `renewal`), a `label`, a `value`, and numeric helpers derived from the value: `amount` + `currency`, `days`, or `isoDate`. It also stores the `excerpt` it came from, the source `line`, the `ruleId` that produced it, a `confidence` (`high`, `medium`, `low`, `verified`) and an `edited` flag.

Keeping the numeric helpers separate from the display `value` lets users edit text freely while comparison still works. `edit.ts` re-derives the helpers whenever a value or category changes.

## Extraction (`extract.ts`, `rules.ts`, `parse.ts`)

1. **Segmenting.** Lines are trimmed and wrapped lines are re-joined. Lines longer than 220 characters split into sentences. Headings are recognised by a trailing colon, ALL CAPS, short Title Case, a short line that introduces a bullet list, a line naming exclusions, or (when blank lines are meaningful) a short unpunctuated line after a blank line. Word files that put a blank line between every paragraph are detected, and blank lines are then ignored. The current heading and whether it is an exclusions section travel with each segment.
2. **Rules.** Each segment is tested against four extractors. Every rule has an id (for example `limit.labelled`), a plain-language description and an example in `RULES`, which is the same list the “How it works” page renders.
3. **Parsing.** `parse.ts` turns text into numbers: currency amounts (symbols, codes, `k`, `million`, `lakh`, `crore`), durations (digits and number words normalised to days, with 30-day months and 365-day years) and dates (ISO, `d Month yyyy`, `Month d, yyyy`, and numeric day-first dates that are flagged ambiguous when both parts are 12 or less).
4. **Confidence.** Confidence is set by which rule fired, not by a score from a model. The same text always gives the same result.
5. **De-duplication.** Fields with the same category, label and value are kept once.

Metadata (insurer, name, policy number, type) uses simple labelled-line patterns, and type uses keyword counts with a minimum score, falling back to `other`.

## Comparison (`compare.ts`, `canonical.ts`)

Limits, waiting periods and dates are grouped by a canonical key chosen from the label (for waiting periods, label plus value). Unrecognised labels fall back to a normalised label key. Exclusions have no stable name, so they are clustered by Jaccard similarity of their word sets (threshold 0.5), at most one match per policy per row.

A row is highlighted when policies disagree or one lacks the item. The “largest figure listed” note appears only when every figure is in the same currency, and it is a statement about the number, not a ranking of the policy.

## Checklist (`checklist.ts`)

A need is a label, a regular expression and a few neutral question templates. For each policy the need is tested against extracted fields, then against the raw text. That gives one of three states: *found in extracted terms*, *mentioned in text only*, *not found in text*. Questions are generated from the state and the matching fields. Needs are only evaluated when the user selects them. Nothing is scored, ranked or recommended.

## Storage (`storage.ts`)

State is one JSON document under `policylens.vault.v1`. On load every policy and field passes through a sanitiser that coerces types, drops unknown categories and clamps string lengths, so corrupt or hand-edited data cannot crash the app. A failed write (for example a full quota) returns a message that the UI shows. JSON import uses the same sanitiser and assigns new ids so existing policies are never overwritten. The store is passed in as an interface so tests use a fake.

## Export (`exporters.ts`)

- **HTML.** Built as a string with every dynamic value passed through `escapeHtml`. It has inline CSS only: no scripts, no external requests, no fonts. A unit test checks that hostile names and excerpts come out escaped.
- **CSV.** All cells are quoted. Text cells that start with `=`, `+`, `-`, `@`, tab or carriage return get a leading apostrophe to stop spreadsheet formula injection.
- **JSON.** Includes raw text and edits, versioned for future migration.

## UI

State lives in `App.tsx` (vault, current view, toast) and is saved to `localStorage` on every change. Views are plain components with local UI state. The detail view edits a draft and writes it back only on Save, so Discard is trivial and unsaved work is visible. Styling is one hand-written CSS file with CSS variables for the navy, cream and gold palette.

## Dependencies

Runtime: `react`, `react-dom`, `pdfjs-dist`, `mammoth`. PDF.js and Mammoth are loaded with dynamic `import()` so they only download when a file is added. Dev: Vite, Vitest, Playwright, TypeScript, ESLint.
