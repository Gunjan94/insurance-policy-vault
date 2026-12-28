import { formatDuration, parseAmounts, parseDates, parseDuration, parseDurations } from "./parse";
import type { Duration, Money } from "./parse";
import {
  BULLET,
  CLAIM_CONTEXT,
  CO_SHARE,
  EXCLUSION_HEADING,
  EXCLUSION_SENTENCE,
  GENERIC_WAITING_LABEL,
  GRACE,
  PREMIUM_LABEL_OK,
  PREMIUM_ONLY,
  RENEWAL_CUE,
  RENEWAL_TERMS,
  SECTION_KEYWORDS,
  STRONG_LIMIT_WORDS,
  TYPE_KEYWORDS,
  WAITING_AFTER,
  WAITING_FIRST,
  WAITING_NAMED,
  WAITING_NONE,
  WAITING_PHRASE,
  WAITING_SUBJECT,
  WEAK_LIMIT_WORDS,
} from "./rules";
import type { Confidence, Policy, PolicyField, PolicyType, SourceKind } from "./types";
import { RAW_TEXT_MAX } from "./types";
import { newId } from "./util";

export interface Segment {
  text: string;
  line: number;
  bullet: boolean;
  section: string;
  inExclusions: boolean;
  /** True for the second and later part of a line split at ";". When it yields no field of its own, its text joins the previous value. */
  continuesPrevious?: boolean;
}

const EXCERPT_MAX = 300;
const VALUE_MAX = 140;

const SMALL_WORDS = new Set(["and", "of", "the", "for", "to", "in", "&", "or", "a", "an", "on"]);

export function isHeading(line: string): boolean {
  const text = line.trim();
  if (text.length < 3 || text.length > 80 || BULLET.test(text)) return false;
  if (parseAmounts(text).length > 0) return false;
  const body = text.replace(/^(?:section|part|clause|article)?\s*\d+(?:\.\d+)*[.):]?\s+/i, "");
  const words = body.replace(/:$/, "").split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 9) return false;
  if (text.endsWith(":")) return true;
  const letters = body.replace(/[^A-Za-z]/g, "");
  if (letters.length >= 4 && letters === letters.toUpperCase()) return true;
  if (/[.;,:!?]$/.test(body) || body.includes(":") || words.length > 6) return false;
  return words.every((word) => SMALL_WORDS.has(word.toLowerCase()) || /^[A-Z0-9&(]/.test(word));
}

const INTRO_HEADING = /^(?:the following|following|we (?:will|shall|do|does)|(?:this|the) (?:policy|insurer|company|plan)|these|this section)\b/i;
const CURRENCY_AT_END = /(?<![A-Za-z])(?:S\s?\$|US\$|A\$|HK\$|NT\$|\$|(?:SGD|USD|EUR|GBP|AUD|MYR|INR|HKD)\$?|RM|Rs\.?|₹|€|£)$/i;

/** A table cell that holds a figure, a date or a "not covered" verdict, as opposed to more label text. */
function isValueCell(cell: string): boolean {
  const text = cell.replace(/^(?:up to|upto|max(?:imum)?|from)\s+/i, "");
  if (parseAmounts(text)[0]?.index === 0 || parseDuration(text)?.index === 0 || parseDates(text)[0]?.index === 0) return true;
  return /^(?:not covered|excluded|not payable|not eligible)\b/i.test(cell);
}

/** A label that ends here is the start of a sentence ("We will pay  S$5,000 ..."), not a table label. */
const SENTENCE_LABEL_END = /\s(?:a|an|the|of|for|to|in|on|at|by|with|from|per|than|under|over|will|shall|may|must|can|is|are|be|pays?|covers?)$/i;

/** Turns a table row such as "Baggage   S$3,000", "Baggage<TAB>S$3,000" or "| Baggage | S$3,000 |" into "Baggage: S$3,000". */
function tableRow(line: string): string | null {
  const text = line.trim();
  const cells = (text.includes("|") ? text.split("|") : text.split(/ {2,}|\t+/)).map((cell) => cell.trim()).filter(Boolean);
  if (cells.length < 2) return null;
  const [label, ...rest] = cells;
  const value = rest.join(" ");
  if (label.length > 60 || /[:.;,]$/.test(label) || label.includes(":") || SENTENCE_LABEL_END.test(label) || !isValueCell(value)) return null;
  // A row with several value columns (plan, ward, limit, deductible) cannot be turned into one label and value.
  if (cells.length > 2 && rest.filter(isValueCell).length > 1) return null;
  return `${label}: ${value}`;
}

/** A line that is only a figure, date or duration: the value half of a label-then-value table. */
function isValueOnly(text: string): boolean {
  if (text.length > 40) return false;
  return parseAmounts(text)[0]?.index === 0 || parseDuration(text)?.index === 0 || parseDates(text)[0]?.index === 0;
}

/** A short line with no sentence punctuation that follows a blank line reads as a section title. */
function isStandaloneTitle(line: string): boolean {
  const words = line.split(/\s+/);
  return words.length <= 5 && !/[.;,:!?]$/.test(line) && !/\d/.test(line) && !BULLET.test(line) && parseAmounts(line).length === 0;
}

/** A plain line under an exclusion lead-in that states a labelled amount ("Baggage limit: S$3,000") is a limit, not another exclusion. */
function isLimitLine(text: string): boolean {
  const first = parseAmounts(text)[0];
  return first !== undefined && (colonBefore(text, first.index) >= 0 || STRONG_LIMIT_WORDS.test(text)) && !EXCLUSION_SENTENCE.test(text);
}

function isShortTitle(line: string): boolean {
  return line.split(/\s+/).length <= 6 && !/[.;,!?]$/.test(line) && !BULLET.test(line) && parseAmounts(line).length === 0 && !/:\s*\S/.test(line);
}

/** Splits the document into sentence-sized segments and tracks the active section heading. */
export function segmentText(rawText: string): Segment[] {
  const lines = rawText.split("\u0000").join(" ").split(/\r?\n/);
  const merged: { text: string; line: number }[] = [];
  lines.forEach((original, index) => {
    const text = (tableRow(original) ?? original).replace(/\s+/g, " ").trim();
    if (!text) {
      merged.push({ text: "", line: index + 1 });
      return;
    }
    const previous = merged[merged.length - 1];
    const hyphenWrap = previous?.text && /[A-Za-z]-$/.test(previous.text) && /^[a-z]/.test(text);
    const symbolWrap = previous?.text && CURRENCY_AT_END.test(previous.text) && /^\d/.test(text);
    const labelThenValue = previous?.text && isValueOnly(text) && isShortTitle(previous.text);
    const continues =
      previous &&
      previous.text &&
      !/[.:;!?]$/.test(previous.text) &&
      /^[a-z(]/.test(text) &&
      !BULLET.test(text) &&
      !isHeading(previous.text);
    if (hyphenWrap) {
      previous.text += text;
    } else if (symbolWrap) {
      previous.text += ` ${text}`;
    } else if (labelThenValue) {
      previous.text = `${previous.text.replace(/:$/, "")}: ${text}`;
    } else if (continues) {
      previous.text += ` ${text}`;
    } else {
      merged.push({ text, line: index + 1 });
    }
  });

  const segments: Segment[] = [];
  let section = "";
  let inExclusions = false;
  let sectionBullets = 0;
  let afterBlank = true;
  // Word documents often come out with a blank line between every paragraph, which says nothing about headings.
  const blanks = merged.filter((entry) => !entry.text).length;
  const blankIsNoise = blanks > (merged.length - blanks) * 0.6;
  for (let index = 0; index < merged.length; index += 1) {
    const entry = merged[index];
    if (!entry.text) {
      afterBlank = true;
      continue;
    }
    let next = index + 1;
    while (next < merged.length && !merged[next].text) next += 1;
    const nextLine = merged[next]?.text ?? "";
    const introducesList = BULLET.test(nextLine) && isShortTitle(entry.text);
    const namedExclusions = EXCLUSION_HEADING.test(entry.text) && isShortTitle(entry.text);
    const standalone = (afterBlank && !blankIsNoise && isStandaloneTitle(entry.text)) || introducesList || namedExclusions;
    afterBlank = false;
    // "We will not pay for any claim arising directly or indirectly from:" is too long to look like a heading.
    const leadIn = entry.text.endsWith(":") && entry.text.length <= 250 && (EXCLUSION_SENTENCE.test(entry.text) || EXCLUSION_HEADING.test(entry.text));
    if (isHeading(entry.text) || standalone || leadIn) {
      const name = entry.text.replace(/:$/, "").trim();
      if (inExclusions && (INTRO_HEADING.test(name) || leadIn)) continue;
      section = name;
      inExclusions = leadIn || EXCLUSION_HEADING.test(name);
      sectionBullets = 0;
      continue;
    }
    const bullet = BULLET.test(entry.text);
    const stripped = entry.text.replace(BULLET, "").trim();
    if (bullet) sectionBullets += 1;
    else if (inExclusions && (sectionBullets > 0 || isLimitLine(stripped))) inExclusions = false;
    let parts = [stripped];
    let semicolons = false;
    if (stripped.length > 220) parts = stripped.split(/(?<=[.;])\s+(?=[A-Z0-9])/);
    else if (stripped.includes(";") && parseAmounts(stripped).length >= 2) {
      parts = stripped.split(/(?<=;)\s+/);
      semicolons = true;
    }
    parts.forEach((part, partIndex) => {
      if (part.length < 3) return;
      segments.push({ text: part, line: entry.line, bullet, section, inExclusions, continuesPrevious: semicolons && partIndex > 0 });
    });
  }
  return segments;
}

function capitalise(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

function cleanLabel(raw: string): string {
  let label = raw.replace(BULLET, "").replace(/\s+/g, " ").trim();
  const filler = /\s+(?:(?:is |are |will be )?(?:covered|payable|paid|limited|reimbursed)|is|are|of|up to|upto|maximum|max|limited to|capped at|reimbursed up to|pays?|at|to|from|for|a|an|the|and|with|=|-|–|—|:|\()$/i;
  let guard = 0;
  while (guard++ < 6) {
    const next = label.replace(/[\s:–—=(,|-]+$/, "").replace(filler, "");
    if (next === label) break;
    label = next;
  }
  label = label.replace(/^(?:the|a|an)\s+/i, "");
  const words = label.split(" ");
  if (label.length > 60 && words.length > 8) label = words.slice(-8).join(" ");
  return capitalise(label);
}

function clauseFrom(text: string, index: number): string {
  const tail = text.slice(index);
  const end = tail.search(/;|(?<![Rr][Ss])\.\s|\.$/);
  return (end > 0 ? tail.slice(0, end) : tail).trim().slice(0, 100);
}

function topicAfter(text: string, index: number): string {
  const match = /\b(?:for|on|towards)\s+([^.,;()]{3,50})/i.exec(text.slice(index));
  return match ? match[1].trim() : "";
}

function colonBefore(text: string, limit: number): number {
  const colon = text.indexOf(":");
  return colon > 1 && colon < limit ? colon : -1;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max).trimEnd()}` : text;
}

function makeField(
  segment: Segment,
  category: PolicyField["category"],
  ruleId: string,
  confidence: Confidence,
  label: string,
  value: string,
  extra: Partial<PolicyField> = {},
): PolicyField {
  return {
    id: newId(),
    category,
    label: label || "Untitled",
    value: truncate(value.replace(/[.;]+$/, ""), VALUE_MAX * 2),
    excerpt: truncate(segment.text, EXCERPT_MAX),
    line: segment.line,
    ruleId,
    confidence,
    edited: false,
    ...extra,
  };
}

const CO_SHARE_ALL = new RegExp(CO_SHARE.source, "gi");
const PERCENT_BEFORE_CUE = /(?<![\d.])\d+(?:\.\d+)?\s?%\s*$/;
/** Sticky: a percentage up to 40 characters after the cue. */
const PERCENT_AFTER_CUE = /(.{0,40}?)(?<![\d.])(\d+(?:\.\d+)?\s?%)/y;
const NEGATED_BEFORE_CUE = /\b(?:no|nil|zero|waived|not applicable)\s+(?:\w+\s+)?$/i;
/** Between the cue and the percentage: a waiver, or the end of the sentence. */
const BROKEN_GAP = /\b(?:not applicable|waived|n\/a)\b|[.;]\s/i;

/** The percentage that belongs to a co-payment or co-insurance cue: just before it ("20% co-payment") or within 40 characters after it. */
function coSharePercent(text: string): { cue: RegExpMatchArray; index: number } | null {
  for (const cue of text.matchAll(CO_SHARE_ALL)) {
    const start = cue.index ?? 0;
    if (NEGATED_BEFORE_CUE.test(text.slice(Math.max(0, start - 24), start))) continue;
    const from = Math.max(0, start - 24);
    const before = PERCENT_BEFORE_CUE.exec(text.slice(from, start));
    if (before) return { cue, index: from + before.index };
    PERCENT_AFTER_CUE.lastIndex = start + cue[0].length;
    const after = PERCENT_AFTER_CUE.exec(text);
    if (after && !BROKEN_GAP.test(after[1])) return { cue, index: PERCENT_AFTER_CUE.lastIndex - after[2].length };
  }
  return null;
}

function extractCoShare(segment: Segment): PolicyField | null {
  const found = coSharePercent(segment.text);
  if (!found) return null;
  const label = /insurance/i.test(found.cue[1]) ? "Co-insurance" : "Co-payment";
  // The cap ("capped at S$3,000") is read as its own limit, so the percentage field stops before it.
  const value = clauseFrom(segment.text, found.index).split(/,\s*(?:capped|up to|subject to|maximum|limited)\b/i)[0];
  return makeField(segment, "limit", "limit.percent", "medium", label, value);
}

function extractLimit(segment: Segment): PolicyField | null {
  const amounts = parseAmounts(segment.text);
  if (amounts.length === 0) return null;
  const first: Money = amounts[0];
  const strong = STRONG_LIMIT_WORDS.test(segment.text);
  const weak = WEAK_LIMIT_WORDS.test(segment.text);
  if (PREMIUM_ONLY.test(segment.text) && !strong) return null;
  const colon = colonBefore(segment.text, first.index);
  const labelled = colon >= 0;
  if (!labelled && !strong && !weak) return null;

  // A premium is a price, not a benefit, unless its label also names a sum insured, benefit or limit.
  const labelText = labelled ? segment.text.slice(0, colon) : segment.text.slice(0, first.index);
  const afterAmount = segment.text.slice(first.index + first.text.length).split(/[.;]/)[0].slice(0, 25);
  if (PREMIUM_ONLY.test(`${labelText} ${afterAmount}`) && !PREMIUM_LABEL_OK.test(labelText)) return null;

  const [ruleId, base]: [string, Confidence] =
    labelled && (strong || weak)
      ? ["limit.labelled", "high"]
      : labelled || strong
        ? ["limit.keyword", "medium"]
        : ["limit.weak", "low"];
  // "S$100 000" or "S$1.000" could mean two different numbers, so the figure stays in the text and the amount is left unset.
  const confidence: Confidence = first.ambiguous ? "low" : base;

  let label: string;
  let value: string;
  if (labelled) {
    label = cleanLabel(segment.text.slice(0, colon));
    value = segment.text.slice(colon + 1).trim().split(/(?<![Rr][Ss])\.\s+(?=[A-Z])/)[0];
  } else {
    const before = cleanLabel(segment.text.slice(0, first.index).split(" ").slice(-8).join(" "));
    label = STRONG_LIMIT_WORDS.test(before) ? before : cleanLabel(topicAfter(segment.text, first.index + first.text.length)) || before;
    value = clauseFrom(segment.text, first.index);
  }
  return makeField(segment, "limit", ruleId, confidence, label || "Amount stated", value, first.ambiguous ? {} : { amount: first.amount, currency: first.currency });
}

// A qualifier ("unless due to emergency", "whether or not pre-existing") belongs to the item before it, so a list is never split in front of one.
const QUALIFIER = "(?:unless|except|whether|provided|including)\\b";
const SEMICOLON_ITEMS = new RegExp(`\\s*;(?!\\s*${QUALIFIER})\\s*`, "i");
const COMMA_ITEMS = new RegExp(`\\s*,(?!\\s*(?:(?:and|or)\\s+)?${QUALIFIER})\\s*(?:(?:and|or)\\s+)?`, "i");
const NO_ITEMS = /^(?:none|nil|n\/a|not applicable|see\b)/i;

function extractExclusions(segment: Segment): PolicyField[] {
  if (segment.inExclusions) {
    if (segment.text.length < 3) return [];
    return [
      makeField(
        segment,
        "exclusion",
        segment.bullet ? "exclusion.section-bullet" : "exclusion.section-line",
        segment.bullet ? "high" : "medium",
        segment.section && !INTRO_HEADING.test(segment.section) ? capitalise(segment.section) : "Exclusions",
        segment.text,
      ),
    ];
  }
  // "Exclusions: war, nuclear risks, and suicide within 12 months."
  const inline = /^([^:]{3,40}):\s*(\S.*)$/.exec(segment.text);
  if (inline && EXCLUSION_HEADING.test(inline[1]) && !/\d/.test(inline[1]) && !NO_ITEMS.test(inline[2])) {
    const items = inline[2].split(inline[2].includes(";") ? SEMICOLON_ITEMS : COMMA_ITEMS);
    return items
      .map((item) => item.replace(/[.;\s]+$/, ""))
      .filter((item) => item.length >= 3)
      .map((item) => makeField(segment, "exclusion", "exclusion.section-line", "medium", capitalise(inline[1].trim()), item));
  }
  if (EXCLUSION_SENTENCE.test(segment.text)) {
    return [makeField(segment, "exclusion", "exclusion.sentence", "medium", "Exclusion wording", segment.text)];
  }
  return [];
}

const WAITING_TOPIC =
  /\b(?:applies? to|applicable to|for|on)\s+((?:(?:all|any)\s+)?[a-z][a-z-]*(?: [a-z][a-z-]*){0,4}?)(?=\s+(?:incurred|within|during|in|after|is|are|arising|claims?|applies|apply)\b|[.,;]|$)/i;
/** Labels that start with a pronoun or "no" say nothing about the topic. */
const VAGUE_WAITING_LABEL = /^(?:no|nil|they|it|this|these|those|such)\b/i;
const CLAUSE_SPLIT = /\s*;\s*|\s*,?\s*\b(?:but|however|whereas)\b,?\s*/i;
/** "Moreover, a waiting period ..." and "In addition, ..." say nothing about the topic, so they are dropped from the clause. */
const LEADING_CONNECTOR = /^(?:(?:moreover|furthermore|additionally|also|and|in addition)\b,?\s*)+/i;
/** Only a comma or "and" between two durations. */
const DURATION_JOIN = /^(?:,\s*(?:and\s+)?|\s+and\s+)$/;

const UNIT_RANK = (text: string): number => (/year|yr/i.test(text) ? 3 : /month|mth/i.test(text) ? 2 : /week|wk/i.test(text) ? 1 : 0);

/** "1 year, 6 months" and "3 months and 2 weeks" are one duration: the second unit is smaller than the first. */
function continuesDuration(text: string, previous: Duration, next: Duration): boolean {
  const gap = text.slice(previous.index + previous.text.length, next.index);
  return DURATION_JOIN.test(gap) && UNIT_RANK(next.text) < UNIT_RANK(previous.text);
}

/** The first duration of the text, with any smaller units that follow it added on ("1 year, 6 months" is 18 months). */
function firstDuration(text: string): Duration | null {
  const all = parseDurations(text);
  if (all.length === 0) return null;
  let last = 0;
  while (last + 1 < all.length && continuesDuration(text, all[last], all[last + 1])) last += 1;
  const chain = all.slice(0, last + 1);
  // Years count as 12 thirty-day months when months follow, so "1 year, 6 months" equals "18 months".
  const hasMonths = chain.some((item) => UNIT_RANK(item.text) === 2);
  const days = chain.reduce((sum, item) => sum + (hasMonths && UNIT_RANK(item.text) === 3 ? Math.round((item.days / 365) * 360) : item.days), 0);
  const end = chain[last].index + chain[last].text.length;
  return { text: text.slice(all[0].index, end), index: all[0].index, days };
}

function waitingLabel(text: string, fallback: string): string {
  const topic = WAITING_TOPIC.exec(text)?.[1];
  return topic ? `Waiting period for ${topic.toLowerCase()}` : fallback;
}

/** Splits a sentence at ";", "but", "however" and "whereas", and between two durations joined by "and" or a comma. */
function waitingClauses(text: string): string[] {
  const clauses: string[] = [];
  for (const part of text.split(CLAUSE_SPLIT)) {
    const trimmed = part.trim().replace(LEADING_CONNECTOR, "");
    if (!trimmed) continue;
    const durations = parseDurations(trimmed);
    let start = 0;
    for (let i = 1; i < durations.length; i += 1) {
      const gapStart = durations[i - 1].index + durations[i - 1].text.length;
      if (continuesDuration(trimmed, durations[i - 1], durations[i])) continue;
      const joins = [...trimmed.slice(gapStart, durations[i].index).matchAll(/,\s*(?:and\s+)?|\s+and\s+/g)];
      const join = joins[joins.length - 1];
      if (!join) continue;
      clauses.push(trimmed.slice(start, gapStart + join.index).trim());
      start = gapStart + join.index + join[0].length;
    }
    clauses.push(trimmed.slice(start).trim());
  }
  return clauses.filter(Boolean);
}

function waitingNone(segment: Segment, clause: string): PolicyField {
  const match = WAITING_NONE.exec(clause);
  const colon = colonBefore(clause, match ? match.index + 1 : clause.length);
  const label = colon >= 0 ? cleanLabel(clause.slice(0, colon)) : waitingLabel(clause, "Waiting period");
  return makeField(segment, "waiting", "waiting.none", "medium", label, "None", { days: 0 });
}

/** `inherit` is true when the previous clause was about waiting periods, so "9 months for maternity" keeps that meaning. */
function waitingDuration(segment: Segment, clause: string, inherit: boolean, several: boolean): PolicyField | null {
  const duration = firstDuration(clause);
  if (!duration) return null;

  let ruleId: string | null = null;
  let confidence: Confidence = "medium";
  if (WAITING_NAMED.test(clause)) {
    ruleId = "waiting.keyword";
    confidence = WAITING_PHRASE.test(clause) ? "high" : "medium";
  } else if (inherit && duration.index <= 4) {
    ruleId = "waiting.keyword";
  } else if (WAITING_FIRST.test(clause) && CLAIM_CONTEXT.test(clause)) {
    ruleId = "waiting.first-period";
  } else if (WAITING_AFTER.test(clause) && CLAIM_CONTEXT.test(clause)) {
    ruleId = "waiting.after";
    confidence = "low";
  }
  if (!ruleId) return null;
  // "Surrender value: after the policy has been in force for 3 years" is a cash value rule, not a waiting period.
  if (ruleId === "waiting.after" && /\b(?:value|bonus)\b/i.test(clause.slice(0, duration.index))) return null;

  const colon = colonBefore(clause, duration.index);
  let label: string;
  let value: string;
  if (colon >= 0) {
    label = cleanLabel(clause.slice(0, colon));
    value = clause.slice(colon + 1).trim();
    // "Waiting period: 30 days for illness and 9 months for maternity": name each period by its own topic.
    if (several && GENERIC_WAITING_LABEL.test(label)) label = waitingLabel(clause.slice(duration.index + duration.text.length), label);
  } else {
    const subject = ruleId === "waiting.after" ? WAITING_SUBJECT.exec(clause)?.[1] : undefined;
    label = cleanLabel(clause.slice(0, duration.index))
      .replace(/\s*(?:during|within|in|after|from)?\s*(?:the )?first$/i, "")
      .replace(/\s+(?:during|within|in|after|from)$/i, "")
      .replace(/^(?:there (?:is|are)\s+)?(?:(?:an?|the)\b\s*)?/i, "");
    label = capitalise(label);
    if (subject) label = `Waiting period for ${subject.toLowerCase()}`;
    else if (ruleId !== "waiting.keyword" && WAITING_TOPIC.test(clause)) label = waitingLabel(clause, label);
    else if (!label || GENERIC_WAITING_LABEL.test(label) || VAGUE_WAITING_LABEL.test(label) || label.length > 45) label = waitingLabel(clause, "Waiting period");
    else if (!/wait|period/i.test(label)) label = `Waiting period for ${label.toLowerCase()}`;
    value = clauseFrom(clause, duration.index);
  }
  return makeField(segment, "waiting", ruleId, confidence, label, value, { days: duration.days });
}

function extractWaiting(segment: Segment): PolicyField[] {
  if (GRACE.test(segment.text)) return [];
  const clauses = waitingClauses(segment.text);
  const several = clauses.filter((clause) => parseDuration(clause)).length > 1;
  const fields: PolicyField[] = [];
  let inherit = false;
  for (const clause of clauses) {
    const none = WAITING_NONE.test(clause);
    const field: PolicyField | null = none ? waitingNone(segment, clause) : waitingDuration(segment, clause, inherit, several);
    if (field) fields.push(field);
    inherit = none || WAITING_NAMED.test(clause) || (inherit && field !== null);
  }
  // "covered after 2 years; not covered in the first 2 years" says one thing twice. Named periods are never merged.
  return fields.filter((field, index) => field.ruleId === "waiting.keyword" || field.ruleId === "waiting.none" || !fields.slice(0, index).some((other) => other.days === field.days));
}

const ADJACENT_CUE = new RegExp(`^\\s*\\(\\s*(${RENEWAL_CUE.source})`, "i");

function lastCue(text: string): { text: string; index: number } | null {
  const pattern = new RegExp(RENEWAL_CUE.source, "gi");
  let cue: { text: string; index: number } | null = null;
  for (const match of text.matchAll(pattern)) cue = { text: match[0].toLowerCase(), index: match.index ?? 0 };
  return cue;
}

/** A cue after the date only counts when it sits in brackets right behind it: "31 December 2026 (expiry)". */
function adjacentCue(text: string): { text: string; index: number } | null {
  const match = ADJACENT_CUE.exec(text);
  return match ? { text: match[1].toLowerCase(), index: 0 } : null;
}

/** `rangeIndex` is the position of the date after a "policy period" style cue: 0 for the start, 1 for the end. */
function renewalLabel(cue: string | null, rangeIndex: number): string {
  if (!cue) return "Date";
  if (/renew/.test(cue)) return "Renewal date";
  if (/maturity/.test(cue)) return "Maturity date";
  if (/expir|end date|valid|cover(?:age)? ends/.test(cue)) return "Expiry date";
  if (/premium due|due date/.test(cue)) return "Premium due date";
  if (/policy period|period of|policy term/.test(cue)) return rangeIndex === 0 ? "Policy start date" : "Policy end date";
  if (/effective|start|commence|inception/.test(cue)) return "Start date";
  return "Date";
}

const CLAUSE_END = /[.;]\s+/g;

function extractRenewal(segment: Segment): PolicyField[] {
  const text = segment.text;
  const results: PolicyField[] = [];
  if (GRACE.test(text)) {
    const duration = parseDuration(text);
    if (duration) {
      results.push(
        makeField(segment, "renewal", "renewal.grace", "high", "Grace period", formatDuration(duration.days), {
          days: duration.days,
        }),
      );
    }
  }
  const dates = parseDates(text).slice(0, 4);
  const boundaries = [...text.matchAll(CLAUSE_END)].map((match) => (match.index ?? 0) + match[0].length);
  let dated = 0;
  for (const date of dates) {
    // The cue must sit in the same clause as the date: "Date of birth: 12 May 1980. Policy renews on 1 Jan 2027."
    const clauseStart = boundaries.filter((end) => end <= date.index).pop() ?? 0;
    const dateEnd = date.index + date.text.length;
    const clauseEnd = boundaries.find((end) => end > dateEnd) ?? text.length;
    const before = text.slice(clauseStart, date.index);
    if (/\b(?:date of birth|dob|born)\b/i.test(before)) continue;
    const found = lastCue(before);
    const cue = found ?? adjacentCue(text.slice(dateEnd, clauseEnd));
    if (!cue) continue;
    const cueStart = clauseStart + (found ? found.index : 0);
    const rangeIndex = found ? dates.filter((other) => other.index > cueStart && other.index < date.index).length : 0;
    dated += 1;
    results.push(
      makeField(segment, "renewal", "renewal.date", date.ambiguous ? "medium" : "high", renewalLabel(cue.text, rangeIndex), date.text, {
        isoDate: date.iso,
      }),
    );
  }
  if (dated === 0 && RENEWAL_TERMS.test(text)) {
    results.push(makeField(segment, "renewal", "renewal.terms", "medium", "Renewal terms", clauseFrom(text, 0)));
  }
  return results;
}

export function extractFields(rawText: string): PolicyField[] {
  const fields: PolicyField[] = [];
  const seen = new Set<string>();
  let previous: PolicyField | undefined;
  const add = (field: PolicyField | null) => {
    if (!field) return;
    const key = `${field.category}|${field.label.toLowerCase()}|${field.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    fields.push(field);
  };
  for (const segment of segmentText(rawText)) {
    const before = fields.length;
    extractExclusions(segment).forEach(add);
    if (!segment.inExclusions) {
      add(extractCoShare(segment));
      add(extractLimit(segment));
    }
    extractWaiting(segment).forEach(add);
    extractRenewal(segment).forEach(add);
    // "Deductible: S$3,500 (Class A); S$2,000 (Class B1)": a part with no field of its own is kept in the value before it.
    if (fields.length > before) {
      previous = fields[fields.length - 1];
    } else if (segment.continuesPrevious && previous) {
      previous.value = truncate(`${previous.value}; ${segment.text.replace(/[.;\s]+$/, "")}`, VALUE_MAX * 2);
      previous.excerpt = truncate(`${previous.excerpt} ${segment.text}`, EXCERPT_MAX);
    } else {
      previous = undefined;
    }
  }
  return fields;
}

export function detectPolicyType(rawText: string): PolicyType {
  const scores = (Object.keys(TYPE_KEYWORDS) as (keyof typeof TYPE_KEYWORDS)[]).map((type) => {
    const score = TYPE_KEYWORDS[type].reduce((sum, pattern) => sum + (rawText.match(pattern)?.length ?? 0), 0);
    return { type, score };
  });
  scores.sort((a, b) => b.score - a.score);
  const [best, next] = scores;
  if (best.score < 3 || best.score === next.score) return "other";
  return best.type;
}

function firstMatch(text: string, pattern: RegExp): string {
  const match = pattern.exec(text);
  return match ? match[1].trim().replace(/[.,;]+$/, "") : "";
}

export function detectInsurer(rawText: string): string {
  const labelled = firstMatch(
    rawText,
    /^\s*(?:insurer|issued by|underwritten by|insurance company|provider|company)\s*[:–-]\s*(.{2,80})$/im,
  );
  if (labelled) return labelled;
  return firstMatch(
    rawText,
    /\b((?:[A-Z][\w&.]*\s){1,4}(?:Insurance|Assurance|Life|General|Mutual)(?:\s(?:Co\.?|Company|Ltd\.?|Limited|Pte\.? Ltd\.?|Berhad|Inc\.?))?)/,
  );
}

export function detectPolicyName(rawText: string, fallback: string): string {
  const labelled = firstMatch(rawText, /^\s*(?:policy (?:name|title)|product(?: name)?|plan(?: name)?)\s*[:–-]\s*(.{2,80})$/im);
  if (labelled) return labelled;
  const first = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(
      (line) =>
        line.length >= 4 &&
        line.length <= 80 &&
        !/[:]/.test(line) &&
        parseAmounts(line).length === 0 &&
        !BULLET.test(line) &&
        !EXCLUSION_HEADING.test(line) &&
        !SECTION_KEYWORDS.test(line),
    );
  return first ?? fallback;
}

export function detectPolicyNumber(rawText: string): string {
  return firstMatch(rawText, /policy\s*(?:no\.?|number|#)\s*[:\-–]?\s*([A-Z0-9][A-Z0-9\-/]{3,24})/i);
}

export interface ExtractOptions {
  sourceName: string;
  sourceKind: SourceKind;
  now?: Date;
}

export function extractPolicy(rawText: string, options: ExtractOptions): Policy {
  const now = (options.now ?? new Date()).toISOString();
  const fallbackName = options.sourceName.replace(/\.[^.]+$/, "") || "Untitled policy";
  return {
    id: newId(),
    name: detectPolicyName(rawText, fallbackName),
    insurer: detectInsurer(rawText),
    type: detectPolicyType(rawText),
    policyNumber: detectPolicyNumber(rawText),
    sourceName: options.sourceName,
    sourceKind: options.sourceKind,
    createdAt: now,
    updatedAt: now,
    rawText: rawText.slice(0, RAW_TEXT_MAX),
    fields: extractFields(rawText),
    notes: "",
  };
}
