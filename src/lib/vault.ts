import { daysBetween } from "./parse";
import type { Policy, PolicyField, PolicyType } from "./types";
import { TYPE_LABEL } from "./types";

export type SortKey = "recent" | "name" | "renewal";

export interface VaultFilters {
  query: string;
  type: PolicyType | "all";
  needsReview: boolean;
  renewingSoon: boolean;
  sort: SortKey;
}

export const DEFAULT_FILTERS: VaultFilters = { query: "", type: "all", needsReview: false, renewingSoon: false, sort: "recent" };

export const RENEWAL_WINDOW_DAYS = 90;

const FUTURE_DATE_LABEL = /renew|expiry|end|maturity|due/i;

/** The soonest renewal, expiry or premium-due date that is today or later. */
export function nextDate(policy: Policy, today: string): { iso: string; label: string; days: number } | null {
  let best: { iso: string; label: string; days: number } | null = null;
  for (const field of policy.fields) {
    if (field.category !== "renewal" || !field.isoDate || !FUTURE_DATE_LABEL.test(field.label)) continue;
    const days = daysBetween(today, field.isoDate);
    if (days < 0) continue;
    if (!best || days < best.days) best = { iso: field.isoDate, label: field.label, days };
  }
  return best;
}

export function needsReviewCount(policy: Policy): number {
  return policy.fields.filter((field) => field.confidence === "low").length;
}

export interface SearchHit {
  policy: Policy;
  matches: PolicyField[];
}

function haystack(field: PolicyField): string {
  return `${field.label} ${field.value} ${field.excerpt}`.toLowerCase();
}

/** Every whitespace-separated term must appear in the policy header or in at least one field. */
export function searchPolicies(policies: Policy[], query: string): SearchHit[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return policies.map((policy) => ({ policy, matches: [] }));
  const hits: SearchHit[] = [];
  for (const policy of policies) {
    const header = `${policy.name} ${policy.insurer} ${policy.policyNumber} ${TYPE_LABEL[policy.type]} ${policy.notes}`.toLowerCase();
    const matches = policy.fields.filter((field) => terms.some((term) => haystack(field).includes(term)));
    const everyTerm = terms.every((term) => header.includes(term) || policy.fields.some((field) => haystack(field).includes(term)));
    if (everyTerm) hits.push({ policy, matches: matches.slice(0, 3) });
  }
  return hits;
}

export function filterPolicies(policies: Policy[], filters: VaultFilters, today: string): SearchHit[] {
  let hits = searchPolicies(policies, filters.query);
  if (filters.type !== "all") hits = hits.filter((hit) => hit.policy.type === filters.type);
  if (filters.needsReview) hits = hits.filter((hit) => needsReviewCount(hit.policy) > 0);
  if (filters.renewingSoon) {
    hits = hits.filter((hit) => {
      const next = nextDate(hit.policy, today);
      return next !== null && next.days <= RENEWAL_WINDOW_DAYS;
    });
  }
  const sorted = [...hits];
  if (filters.sort === "name") sorted.sort((a, b) => a.policy.name.localeCompare(b.policy.name));
  else if (filters.sort === "renewal") {
    sorted.sort((a, b) => (nextDate(a.policy, today)?.days ?? Infinity) - (nextDate(b.policy, today)?.days ?? Infinity));
  } else sorted.sort((a, b) => b.policy.updatedAt.localeCompare(a.policy.updatedAt));
  return sorted;
}

export function countByCategory(policy: Policy) {
  return {
    limit: policy.fields.filter((field) => field.category === "limit").length,
    exclusion: policy.fields.filter((field) => field.category === "exclusion").length,
    waiting: policy.fields.filter((field) => field.category === "waiting").length,
    renewal: policy.fields.filter((field) => field.category === "renewal").length,
  };
}

export function relativeDays(days: number): string {
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  if (days === -1) return "yesterday";
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export function downloadText(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
