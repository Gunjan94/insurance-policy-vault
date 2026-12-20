# Limitations

PolicyLens is a reading aid. Read this before relying on it.

## What it is not

- **Not advice.** It does not give insurance, medical, legal or financial advice. It does not say whether cover is enough, which policy is better, or what to buy. The checklist only reports what the text mentions for needs the user selects, and drafts questions to ask the insurer.
- **Not a diagnosis tool.** It does not interpret medical conditions or decide whether a condition is covered.
- **Not an authority.** The policy document and the insurer’s written confirmation are the only authoritative sources.

## Extraction

- **Keyword rules, not understanding.** Rules match patterns. They can miss items, extract the wrong sentence, or attach a number to the wrong label. Low-confidence items are flagged, but a High item can still be wrong.
- **Not found is not “not covered”.** An item the rules missed looks the same as an item the policy does not contain. The comparison and checklist say “not found in text” for this reason.
- **Exclusions and conditions.** An exclusion with exceptions (“except in an emergency”) is stored as one sentence. Cross-references (“see Section 5”) are not followed. Definitions elsewhere in the document are not linked to the terms that use them.
- **Limits have structure PolicyLens does not model.** Per-claim, per-year, lifetime, sub-limits, co-payments, age bands and plan tiers are left in the value text. Only the first amount in a line is read into the numeric field. Comparison uses that first amount.
- **Tables.** Text extracted from table cells arrives as a stream of fragments. PolicyLens works best on “Label: value” lines. Multi-column benefit schedules often extract poorly. Paste the rows you care about or edit the result.
- **Durations.** A month is counted as 30 days and a year as 365, so “12 months” (360 days) and “1 year” (365 days) differ by five days. Hours are not parsed.
- **Dates.** Numeric dates are read day-first (31/12/2026, 03/04/2026 is 3 April). Ambiguous ones are marked Medium. Dates without a year, and dates in other languages or calendars, are not read. “Next upcoming date” only looks at renewal, expiry, end, maturity and premium-due dates.
- **Currencies.** Common symbols and ISO codes are recognised. A bare `$` is kept as `$` and is never treated as equal to SGD or USD. There is no currency conversion, so the “largest figure listed” note only appears when all figures use one currency.
- **Headings.** Section detection is heuristic. A list of exclusions without a recognisable heading may be read sentence by sentence, and a short non-bulleted line after an exclusions list may end the section early.
- **Language.** English only.

## Files

- **No OCR.** Scanned or image-only PDFs have no text layer. PolicyLens says so and asks you to paste the text.
- **Encrypted or damaged files** are rejected with a message.
- **Old `.doc`, `.pages`, images, spreadsheets** are not supported.
- **Size.** Files over 10 MB are refused.
- **Layout.** PDF text comes out in reading order from PDF.js, which can interleave columns. Headers, footers and page numbers are not removed.

## Storage and privacy

- **`localStorage` only.** About 5 MB per browser origin. The raw text of every policy is stored, so a large vault can fill it. The app shows a message if a save fails.
- **Not encrypted at rest.** Anyone with access to the browser profile can read the vault. Do not use a shared or public computer. Export a JSON backup before clearing site data.
- **No sync.** There is no cloud copy and no multi-device sync. Move data with the JSON backup.
- **Sensitive data.** Policy documents can contain personal and health information. Exported HTML, CSV and JSON files contain the same data, so store them with care.

## Product scope

- No reminders or notifications. “Dates within 90 days” is a filter, not an alert.
- No premium tracking, claims tracking or document storage beyond text.
- No accounts, sharing or collaboration.
- The sample policies are fictitious wording written for the demo, not real products.

## Testing

- Unit tests cover the rules against small hand-written passages and the four samples. The rules have not been tested against a large corpus of real policies, so real documents will expose cases the tests do not.
- End-to-end tests run in Chromium only.
