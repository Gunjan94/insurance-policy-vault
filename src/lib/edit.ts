import { parseAmounts, parseDates, parseDuration } from "./parse";
import type { Category, PolicyField } from "./types";
import { newId } from "./util";

/** Re-derives the numeric helpers (amount, days, date) from the visible value text. */
export function deriveNumbers(category: Category, label: string, value: string): Partial<PolicyField> {
  const cleared: Partial<PolicyField> = { amount: undefined, currency: undefined, days: undefined, isoDate: undefined };
  if (category === "limit") {
    const money = parseAmounts(value)[0];
    // An ambiguous figure such as "S$100 000" stays in the text only.
    return money && !money.ambiguous ? { ...cleared, amount: money.amount, currency: money.currency } : cleared;
  }
  if (category === "waiting") {
    if (/^\s*(none|nil|no waiting|zero|n\/a)/i.test(value)) return { ...cleared, days: 0 };
    const duration = parseDuration(value);
    return duration ? { ...cleared, days: duration.days } : cleared;
  }
  if (category === "renewal") {
    const date = parseDates(value)[0];
    if (date) return { ...cleared, isoDate: date.iso };
    if (/grace/i.test(label)) {
      const duration = parseDuration(value);
      if (duration) return { ...cleared, days: duration.days };
    }
  }
  return cleared;
}

/** Applies a user edit. Any edit marks the field as verified by hand. */
export function applyFieldEdit(
  field: PolicyField,
  patch: Partial<Pick<PolicyField, "label" | "value" | "category">>,
): PolicyField {
  const next = { ...field, ...patch };
  return {
    ...next,
    ...deriveNumbers(next.category, next.label, next.value),
    edited: true,
    confidence: "verified",
  };
}

export function verifyField(field: PolicyField): PolicyField {
  return { ...field, confidence: "verified", edited: field.edited };
}

export function newManualField(category: Category): PolicyField {
  return {
    id: newId(),
    category,
    label: "New item",
    value: "",
    excerpt: "",
    line: 0,
    ruleId: "manual",
    confidence: "verified",
    edited: true,
  };
}
