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
- **Limits have structure PolicyLens does not model.** Sub-limits, age bands and plan tiers are left in the value text. Only the first amount in a line is read into the numeric field, and comparison uses that first amount. Comparison does read the unit (per day, visit, claim, trip, person, policy year, lifetime) when the text names one: two figures with different units are shown as different, and one with no stated unit is treated as compatible with any unit.
- **Percentages.** Only co-insurance and co-payment percentages are read (rule `limit.percent`, kept as text such as “10% of the bill”). Other percentages, such as “we reimburse 80% of eligible expenses”, stay in the value text and are not compared.
- **Tables.** Two-column rows are read when the label and value are separated by two or more spaces, a tab or a pipe (`Baggage   S$3,000`), and when a short label line is followed directly by a line holding only a figure, date or duration. A table with three or more columns keeps only the first cell as the label and joins the rest into the value. Cells that wrap onto several lines, rows split by a blank line (common in Word files), merged cells and tables whose values are not figures, dates or durations are not read. Check the item count after adding a table.
- **Durations.** A month is counted as 30 days and a year as 365. When two waiting periods are both written in months or years they are compared in whole months, so “12 months” equals “1 year”; a period in days is compared in days. Decimal years are rounded to whole months (1.5 years is 18 months). Hours are not parsed.
- **Several periods in one sentence.** A sentence is split at “;”, “but”, “however” and “whereas” and between durations joined by “and”. Each duration is paired with the topic nearest to it, which can be wrong in long or nested sentences. Sentences such as “covered after 24 months” are read at Low confidence (rule `waiting.after`) because “after” can also describe claim filing.
- **Dates.** A date is used only when its renewal, expiry or start cue is in the same clause (a sentence part ending at “.” or “;”). A date with no cue of its own, such as a date of birth or a date of issue, is skipped. A start and end are guessed by position only after “policy period”, “period of insurance” or “policy term”. Numeric dates are read day-first (31/12/2026, 03/04/2026 is 3 April). Ambiguous ones are marked Medium. Dates without a year, and dates in other languages or calendars, are not read. “Next upcoming date” only looks at renewal, expiry, end, maturity and premium-due dates.
- **Number formats.** Western (1,000,000), Indian (5,00,000), and unambiguous European (1.000.000 or 30.000,00) grouping are read. A figure that could mean two things (`S$100 000`, `S$1.000`, `S$30,00`) is kept in the value text with Low confidence and no numeric amount, so it is not compared. Words such as “50,000 dollars” are not read.
- **Currencies.** Common symbols and ISO codes are recognised, including `S $` and `SGD$`. A bare `$` is kept as `$` and is never treated as equal to SGD or USD. There is no currency conversion, so the “largest figure listed” note only appears when all figures use one currency.
- **Exclusion lists.** A list is found under a heading or a colon-ended lead-in (“We do not cover:”, “This policy does not cover:”), or inline after “Exclusions:”. An inline list is split at commas or semicolons, which can break an item that contains a comma.
- **Headings.** Section detection is heuristic. A list of exclusions without a recognisable heading may be read sentence by sentence, and a short non-bulleted line after an exclusions list may end the section early.
- **Language.** English only.
- **Policy name.** The name is taken from a “Policy name:” line or the first short line that is not a section word, bullet, amount or labelled line. Check it for scanned or unusual layouts.

## Files

- **No OCR.** Scanned or image-only PDFs have no text layer. PolicyLens says so and asks you to paste the text.
- **Encrypted or damaged files** are rejected with a message.
- **Old `.doc`, `.pages`, images, spreadsheets** are not supported.
- **Size.** Files over 10 MB are refused. The source text kept for highlighting is limited to the first 200,000 characters. PolicyLens says so when text is cut, but items found later in a very long document lose their source highlight.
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
