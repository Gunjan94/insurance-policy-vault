import { formatDuration, parseAmounts, parseDates, parseDuration } from "./parse";
import type { Money } from "./parse";
import {
  BULLET,
  CLAIM_CONTEXT,
  EXCLUSION_HEADING,
  EXCLUSION_SENTENCE,
  GRACE,
  PREMIUM_ONLY,
  RENEWAL_CUE,
  RENEWAL_TERMS,
  STRONG_LIMIT_WORDS,
  TYPE_KEYWORDS,
  WAITING_AFTER,
  WAITING_FIRST,
  WAITING_NAMED,
  WAITING_NONE,
  WAITING_PHRASE,
  WEAK_LIMIT_WORDS,
} from "./rules";
import type { Confidence, Policy, PolicyField, PolicyType, SourceKind } from "./types";
import { newId } from "./util";

export interface Segment {
  text: string;
  line: number;
  bullet: boolean;
  section: string;
  inExclusions: boolean;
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

const INTRO_HEADING = /^(?:the following|following|we (?:will|shall)|these|this section)\b/i;

/** A short line with no sentence punctuation that follows a blank line reads as a section title. */
function isStandaloneTitle(line: string): boolean {
  const words = line.split(/\s+/);
  return words.length <= 5 && !/[.;,:!?]$/.test(line) && !/\d/.test(line) && !BULLET.test(line) && parseAmounts(line).length === 0;
}

function isShortTitle(line: string): boolean {
  return line.split(/\s+/).length <= 6 && !/[.;,!?]$/.test(line) && !BULLET.test(line) && parseAmounts(line).length === 0 && !/:\s*\S/.test(line);
}

/** Splits the document into sentence-sized segments and tracks the active section heading. */
export function segmentText(rawText: string): Segment[] {
  const lines = rawText.split("\u0000").join(" ").split(/\r?\n/);
  const merged: { text: string; line: number }[] = [];
  lines.forEach((original, index) => {
    const text = original.replace(/\s+/g, " ").trim();
    if (!text) {
      merged.push({ text: "", line: index + 1 });
      return;
    }
    const previous = merged[merged.length - 1];
    const continues =
      previous &&
      previous.text &&
      !/[.:;!?]$/.test(previous.text) &&
      /^[a-z(]/.test(text) &&
      !BULLET.test(text) &&
      !isHeading(previous.text);
    if (continues) {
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
    const nextLine = merged.slice(index + 1).find((item) => item.text)?.text ?? "";
    const introducesList = BULLET.test(nextLine) && isShortTitle(entry.text);
    const namedExclusions = EXCLUSION_HEADING.test(entry.text) && isShortTitle(entry.text);
    const standalone = (afterBlank && !blankIsNoise && isStandaloneTitle(entry.text)) || introducesList || namedExclusions;
    afterBlank = false;
    if (isHeading(entry.text) || standalone) {
      const name = entry.text.replace(/:$/, "").trim();
      if (inExclusions && INTRO_HEADING.test(name)) continue;
      section = name;
      inExclusions = EXCLUSION_HEADING.test(name);
      sectionBullets = 0;
      continue;
    }
    const bullet = BULLET.test(entry.text);
    if (bullet) sectionBullets += 1;
    else if (inExclusions && sectionBullets > 0) inExclusions = false;
    const stripped = entry.text.replace(BULLET, "").trim();
    const parts = stripped.length > 220 ? stripped.split(/(?<=[.;])\s+(?=[A-Z0-9])/) : [stripped];
    for (const part of parts) {
      if (part.length < 3) continue;
      segments.push({ text: part, line: entry.line, bullet, section, inExclusions });
    }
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
    const next = label.replace(/[\s:–—=(,-]+$/, "").replace(filler, "");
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
  const end = tail.search(/;|\.\s|\.$/);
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

  const [ruleId, confidence]: [string, Confidence] =
    labelled && (strong || weak)
      ? ["limit.labelled", "high"]
      : labelled || strong
        ? ["limit.keyword", "medium"]
        : ["limit.weak", "low"];

  let label: string;
  let value: string;
  if (labelled) {
    label = cleanLabel(segment.text.slice(0, colon));
    value = segment.text.slice(colon + 1).trim();
  } else {
    const before = cleanLabel(segment.text.slice(0, first.index).split(" ").slice(-8).join(" "));
    label = STRONG_LIMIT_WORDS.test(before) ? before : cleanLabel(topicAfter(segment.text, first.index + first.text.length)) || before;
    value = clauseFrom(segment.text, first.index);
  }
  return makeField(segment, "limit", ruleId, confidence, label || "Amount stated", value, {
    amount: first.amount,
    currency: first.currency,
  });
}

function extractExclusion(segment: Segment): PolicyField | null {
  if (segment.inExclusions) {
    if (segment.text.length < 3) return null;
    return makeField(
      segment,
      "exclusion",
      segment.bullet ? "exclusion.section-bullet" : "exclusion.section-line",
      segment.bullet ? "high" : "medium",
      segment.section && !INTRO_HEADING.test(segment.section) ? capitalise(segment.section) : "Exclusions",
      segment.text,
    );
  }
  if (EXCLUSION_SENTENCE.test(segment.text)) {
    return makeField(segment, "exclusion", "exclusion.sentence", "medium", "Exclusion wording", segment.text);
  }
  return null;
}

const GENERIC_WAITING_LABEL = /^(?:waiting|qualifying|elimination|deferment|deferred|survival|cooling[- ]off)?(?:\s*period|\s*time)?$|^(?:no|nil)\b/i;
const WAITING_TOPIC =
  /\b(?:applies? to|applicable to|for|on)\s+(?:all\s+|any\s+)?([a-z][a-z-]*(?: [a-z][a-z-]*){0,4}?)(?=\s+(?:incurred|within|during|in|after|is|are|arising|claims?|applies|apply)\b|[.,;]|$)/i;

function waitingLabel(text: string, fallback: string): string {
  const topic = WAITING_TOPIC.exec(text)?.[1];
  return topic ? `Waiting period for ${topic.toLowerCase()}` : fallback;
}

function extractWaiting(segment: Segment): PolicyField | null {
  const text = segment.text;
  if (GRACE.test(text)) return null;
  if (WAITING_NONE.test(text)) {
    const match = WAITING_NONE.exec(text);
    const colon = colonBefore(text, match ? match.index + 1 : text.length);
    const label = colon >= 0 ? cleanLabel(text.slice(0, colon)) : waitingLabel(text, "Waiting period");
    return makeField(segment, "waiting", "waiting.none", "medium", label, "None", { days: 0 });
  }
  const duration = parseDuration(text);
  if (!duration) return null;

  let ruleId: string | null = null;
  let confidence: Confidence = "medium";
  if (WAITING_NAMED.test(text)) {
    ruleId = "waiting.keyword";
    confidence = WAITING_PHRASE.test(text) ? "high" : "medium";
  } else if (WAITING_FIRST.test(text) && CLAIM_CONTEXT.test(text)) {
    ruleId = "waiting.first-period";
  } else if (WAITING_AFTER.test(text) && CLAIM_CONTEXT.test(text)) {
    ruleId = "waiting.after";
    confidence = "low";
  }
  if (!ruleId) return null;

  const colon = colonBefore(text, duration.index);
  let label: string;
  let value: string;
  if (colon >= 0) {
    label = cleanLabel(text.slice(0, colon));
    value = text.slice(colon + 1).trim();
  } else {
    label = cleanLabel(text.slice(0, duration.index))
      .replace(/\s*(?:during|within|in|after|from)?\s*(?:the )?first$/i, "")
      .replace(/\s+(?:during|within|in|after|from)$/i, "");
    if (ruleId !== "waiting.keyword" && WAITING_TOPIC.test(text)) label = waitingLabel(text, label);
    else if (!label || GENERIC_WAITING_LABEL.test(label) || label.length > 45) label = waitingLabel(text, "Waiting period");
    else if (!/wait|period/i.test(label)) label = `Waiting period for ${label.toLowerCase()}`;
    value = clauseFrom(text, duration.index);
  }
  return makeField(segment, "waiting", ruleId, confidence, label, value, { days: duration.days });
}

function lastCue(text: string): string | null {
  const pattern = new RegExp(RENEWAL_CUE.source, "gi");
  let cue: string | null = null;
  for (const match of text.matchAll(pattern)) cue = match[0].toLowerCase();
  return cue;
}

function renewalLabel(cue: string | null, index: number): string {
  if (!cue) return "Date";
  if (/renew/.test(cue)) return "Renewal date";
  if (/maturity/.test(cue)) return "Maturity date";
  if (/expir|end date|valid|cover(?:age)? ends/.test(cue)) return "Expiry date";
  if (/premium due|due date/.test(cue)) return "Premium due date";
  if (/policy period|period of/.test(cue)) return index === 0 ? "Policy start date" : "Policy end date";
  if (/effective|start|commence|inception|policy term/.test(cue)) return index === 0 ? "Start date" : "End date";
  return "Date";
}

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
  const dates = parseDates(text).slice(0, 2);
  if (dates.length > 0 && RENEWAL_CUE.test(text)) {
    dates.forEach((date, index) => {
      const cue = lastCue(text.slice(0, date.index)) ?? lastCue(text);
      results.push(
        makeField(
          segment,
          "renewal",
          "renewal.date",
          date.ambiguous ? "medium" : "high",
          renewalLabel(cue, index),
          date.text,
          { isoDate: date.iso },
        ),
      );
    });
  } else if (dates.length === 0 && RENEWAL_TERMS.test(text)) {
    results.push(makeField(segment, "renewal", "renewal.terms", "medium", "Renewal terms", clauseFrom(text, 0)));
  }
  return results;
}

export function extractFields(rawText: string): PolicyField[] {
  const fields: PolicyField[] = [];
  const seen = new Set<string>();
  const add = (field: PolicyField | null) => {
    if (!field) return;
    const key = `${field.category}|${field.label.toLowerCase()}|${field.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    fields.push(field);
  };
  for (const segment of segmentText(rawText)) {
    add(extractExclusion(segment));
    if (!segment.inExclusions) add(extractLimit(segment));
    add(extractWaiting(segment));
    extractRenewal(segment).forEach(add);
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
    .find((line) => line.length >= 4 && line.length <= 80 && !/[:]/.test(line) && parseAmounts(line).length === 0);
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
    rawText,
    fields: extractFields(rawText),
    notes: "",
  };
}
