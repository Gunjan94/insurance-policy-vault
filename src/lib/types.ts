export type PolicyType = "health" | "life" | "travel" | "other";
export type Category = "limit" | "exclusion" | "waiting" | "renewal";
/** "verified" means the user confirmed or edited the value by hand. */
export type Confidence = "high" | "medium" | "low" | "verified";
export type SourceKind = "pdf" | "docx" | "txt" | "paste" | "sample" | "import";

export const POLICY_TYPES: PolicyType[] = ["health", "life", "travel", "other"];
export const CATEGORIES: Category[] = ["limit", "exclusion", "waiting", "renewal"];

export const TYPE_LABEL: Record<PolicyType, string> = {
  health: "Health",
  life: "Life",
  travel: "Travel",
  other: "Other",
};

export const CATEGORY_LABEL: Record<Category, string> = {
  limit: "Coverage limits",
  exclusion: "Exclusions",
  waiting: "Waiting periods",
  renewal: "Renewal & dates",
};

export const CATEGORY_SINGULAR: Record<Category, string> = {
  limit: "Limit",
  exclusion: "Exclusion",
  waiting: "Waiting period",
  renewal: "Renewal / date",
};

/** Longest source text kept per policy. Longer text is cut when the policy is stored. */
export const RAW_TEXT_MAX = 200_000;

export interface PolicyField {
  id: string;
  category: Category;
  label: string;
  value: string;
  /** Parsed from `value` for limits. */
  amount?: number;
  currency?: string;
  /** Parsed from `value` for waiting periods and grace periods. */
  days?: number;
  /** Parsed from `value` for renewal dates, as YYYY-MM-DD. */
  isoDate?: string;
  /** Sentence or line of the source document the value came from. */
  excerpt: string;
  /** 1-based line number in the source text (0 for manual fields). */
  line: number;
  /** Id of the rule that produced the field, or "manual". */
  ruleId: string;
  confidence: Confidence;
  edited: boolean;
}

export interface Policy {
  id: string;
  name: string;
  insurer: string;
  type: PolicyType;
  policyNumber: string;
  sourceName: string;
  sourceKind: SourceKind;
  createdAt: string;
  updatedAt: string;
  rawText: string;
  fields: PolicyField[];
  notes: string;
}

export interface VaultState {
  policies: Policy[];
  selectedNeeds: string[];
  compareIds: string[];
}
