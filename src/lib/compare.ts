import { canonicalKey } from "./canonical";
import { formatDuration, formatIsoDate, formatMoney, parseAmounts, wholeMonths } from "./parse";
import { GENERIC_WAITING_LABEL } from "./rules";
import type { Category, Confidence, Policy, PolicyField } from "./types";
import { CATEGORIES } from "./types";
import { jaccard } from "./util";

export interface CompareCell {
  fieldIds: string[];
  display: string;
  amount?: number;
  currency?: string;
  /** What the amount is per: day, visit, claim, trip, policy year, lifetime and so on. Unset when the text names none. */
  unit?: string;
  days?: number;
  isoDate?: string;
  confidence: Confidence;
  excerpt: string;
}

export interface CompareRow {
  category: Category;
  key: string;
  label: string;
  /** One entry per compared policy, in order. Null when the policy has no matching item. */
  cells: (CompareCell | null)[];
  /** True when the policies disagree or one of them has no matching item. */
  differs: boolean;
  /** Index of the numerically largest limit when every figure shares one currency. */
  largestIndex: number | null;
}

const EXCLUSION_MATCH_THRESHOLD = 0.5;

function displayFor(field: PolicyField): string {
  if (field.category === "limit" && field.amount !== undefined && field.currency) {
    const money = parseAmounts(field.value)[0];
    const qualifier = money ? field.value.slice(money.index + money.text.length).replace(/^[\s,;:-]+/, "").trim() : "";
    const head = formatMoney(field.amount, field.currency);
    return qualifier ? `${head} ${qualifier}`.slice(0, 120) : head;
  }
  if (field.category === "waiting" && field.days !== undefined) return field.days === 0 ? "None" : formatDuration(field.days);
  if (field.category === "renewal" && field.isoDate) return formatIsoDate(field.isoDate);
  return field.value;
}

const UNIT_PATTERNS: [string, RegExp][] = [
  ["lifetime", /\blifetime\b/i],
  ["day", /\b(?:per|each(?: and every)?|every|a)\s+(?:day|night)\b|\/\s?day\b|\bdaily\b/i],
  ["visit", /\b(?:per|each(?: and every)?|every|a)\s+(?:visit|consultation)\b/i],
  ["claim", /\b(?:per|each(?: and every)?|every|a)\s+(?:claim|incident|illness|disability|event|item|procedure)\b/i],
  ["trip", /\b(?:per|each(?: and every)?|every|a)\s+trip\b/i],
  ["person", /\b(?:per|each(?: and every)?|every|a)\s+(?:insured\s+)?person\b/i],
  ["policy year", /\b(?:per|each(?: and every)?|every|a)\s+(?:policy\s+)?(?:year|annum)\b|\bannual(?:ly)?\b|\byearly\b|\bp\.a\b/i],
  ["month", /\b(?:per|each(?: and every)?|every|a)\s+month\b|\bmonthly\b|\/\s?month\b/i],
  ["week", /\b(?:per|each(?: and every)?|every|a)\s+week\b|\bweekly\b|\/\s?week\b/i],
  ["admission", /\b(?:per|each(?: and every)?|every|a)\s+(?:hospital\s+)?admission\b/i],
  ["accident", /\b(?:per|each(?: and every)?|every|a)\s+accident\b/i],
  ["delivery", /\b(?:per|each(?: and every)?|every|a)\s+delivery\b/i],
];

/** The unit comes only from the words next to the first amount, so a label or a second figure cannot change it. */
function unitOf(field: PolicyField): string | undefined {
  const amounts = parseAmounts(field.value);
  const text = amounts.length ? field.value.slice(amounts[0].index, amounts[1]?.index) : field.value;
  return UNIT_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0];
}

function lowestConfidence(fields: PolicyField[]): Confidence {
  const order: Confidence[] = ["low", "medium", "high", "verified"];
  return fields.reduce<Confidence>((worst, field) => (order.indexOf(field.confidence) < order.indexOf(worst) ? field.confidence : worst), "verified");
}

function toCell(fields: PolicyField[]): CompareCell {
  const first = fields[0];
  return {
    fieldIds: fields.map((field) => field.id),
    display: [...new Set(fields.map(displayFor))].join("  |  "),
    amount: first.amount,
    currency: first.currency,
    unit: first.category === "limit" ? unitOf(first) : undefined,
    days: first.days,
    isoDate: first.isoDate,
    confidence: lowestConfidence(fields),
    excerpt: first.excerpt,
  };
}

/** Two units clash only when both are known and different. */
function unitsClash(a: CompareCell, b: CompareCell): boolean {
  return a.unit !== undefined && b.unit !== undefined && a.unit !== b.unit;
}

function cellsEqual(a: CompareCell | null, b: CompareCell | null): boolean {
  if (!a || !b) return false;
  if (a.amount !== undefined && b.amount !== undefined) return a.amount === b.amount && a.currency === b.currency && !unitsClash(a, b);
  if (a.days !== undefined && b.days !== undefined) {
    const monthsA = wholeMonths(a.days);
    const monthsB = wholeMonths(b.days);
    return monthsA !== undefined && monthsB !== undefined ? monthsA === monthsB : a.days === b.days;
  }
  if (a.isoDate && b.isoDate) return a.isoDate === b.isoDate;
  return a.display.toLowerCase() === b.display.toLowerCase();
}

function finishRow(category: Category, key: string, label: string, cells: (CompareCell | null)[]): CompareRow {
  const present = cells.filter((cell): cell is CompareCell => cell !== null);
  let differs = present.length < cells.length;
  if (!differs && present.length > 1 && category !== "exclusion") differs = present.some((cell) => !cellsEqual(cell, present[0]));
  let largestIndex: number | null = null;
  if (category === "limit") {
    const numeric = cells
      .map((cell, index) => ({ cell, index }))
      .filter((entry): entry is { cell: CompareCell; index: number } => entry.cell?.amount !== undefined);
    const currencies = new Set(numeric.map((entry) => entry.cell.currency));
    const units = new Set(numeric.map((entry) => entry.cell.unit).filter((unit) => unit !== undefined));
    if (numeric.length > 1 && currencies.size === 1 && units.size <= 1) {
      const max = Math.max(...numeric.map((entry) => entry.cell.amount ?? 0));
      const winners = numeric.filter((entry) => entry.cell.amount === max);
      if (winners.length === 1 && numeric.some((entry) => entry.cell.amount !== max)) largestIndex = winners[0].index;
    }
  }
  return { category, key, label, cells, differs, largestIndex };
}

function keyedRows(category: Category, policies: Policy[]): CompareRow[] {
  const order: string[] = [];
  const labels = new Map<string, string>();
  const byKey = new Map<string, PolicyField[][]>();
  policies.forEach((policy, policyIndex) => {
    for (const field of policy.fields.filter((item) => item.category === category)) {
      // A waiting row is keyed on its label. The value is only consulted when the label names no topic.
      const generic = category === "waiting" && GENERIC_WAITING_LABEL.test(field.label.trim());
      const { key, display } = canonicalKey(generic ? `${field.label} ${field.value}` : field.label, category);
      if (!byKey.has(key)) {
        byKey.set(key, policies.map(() => []));
        order.push(key);
        labels.set(key, display);
      }
      byKey.get(key)![policyIndex].push(field);
    }
  });
  return order.map((key) =>
    finishRow(
      category,
      key,
      labels.get(key) ?? key,
      byKey.get(key)!.map((fields) => (fields.length ? toCell(fields) : null)),
    ),
  );
}

function exclusionRows(policies: Policy[]): CompareRow[] {
  interface Draft {
    representative: string;
    label: string;
    perPolicy: PolicyField[][];
  }
  const drafts: Draft[] = [];
  policies.forEach((policy, policyIndex) => {
    for (const field of policy.fields.filter((item) => item.category === "exclusion")) {
      const text = field.value || field.label;
      let best: Draft | null = null;
      let bestScore = 0;
      for (const draft of drafts) {
        if (draft.perPolicy[policyIndex].length > 0) continue;
        const score = jaccard(draft.representative, text);
        if (score >= EXCLUSION_MATCH_THRESHOLD && score > bestScore) {
          best = draft;
          bestScore = score;
        }
      }
      if (!best) {
        best = { representative: text, label: text.length > 90 ? `${text.slice(0, 90)}…` : text, perPolicy: policies.map(() => []) };
        drafts.push(best);
      }
      best.perPolicy[policyIndex].push(field);
    }
  });
  return drafts.map((draft, index) =>
    finishRow("exclusion", `exclusion:${index}`, draft.label, draft.perPolicy.map((fields) => (fields.length ? toCell(fields) : null))),
  );
}

export interface Comparison {
  policies: Policy[];
  rows: CompareRow[];
}

export function comparePolicies(policies: Policy[]): Comparison {
  const rows: CompareRow[] = [];
  for (const category of CATEGORIES) {
    rows.push(...(category === "exclusion" ? exclusionRows(policies) : keyedRows(category, policies)));
  }
  return { policies, rows };
}
