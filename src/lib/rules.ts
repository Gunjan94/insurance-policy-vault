import type { Category, Confidence } from "./types";

/** Every extraction rule is listed here so the UI can show exactly what produced a field. */
export interface RuleInfo {
  id: string;
  category: Category;
  title: string;
  description: string;
  confidence: string;
  example: string;
}

export const RULES: RuleInfo[] = [
  {
    id: "limit.labelled",
    category: "limit",
    title: "Labelled amount",
    description:
      "A line shaped like “Label: amount” that also contains a benefit cue: a strong word (sum insured, limit, maximum, benefit, annual, lifetime, sub-limit) or a weaker one (up to, per day, per trip, excess, co-payment, reimburse).",
    confidence: "High",
    example: "Hospital room and board: up to S$300 per day",
  },
  {
    id: "limit.keyword",
    category: "limit",
    title: "Benefit sentence with an amount",
    description:
      "A currency amount in a line that has a “Label:” shape or a strong benefit word, but not a full set of cues.",
    confidence: "Medium",
    example: "Baggage loss: S$3,000   or   The insurer will pay a maximum of S$5,000 for dental treatment.",
  },
  {
    id: "limit.weak",
    category: "limit",
    title: "Weak amount cue",
    description:
      "A sentence with a currency amount and only a weaker cue such as “up to”, “per day”, “per trip”, “excess”, “deductible” or “co-payment”, with no label shape.",
    confidence: "Low",
    example: "Excess of $100 applies to each claim.",
  },
  {
    id: "limit.percent",
    category: "limit",
    title: "Co-insurance or co-payment share",
    description:
      "A sentence that mentions co-insurance or co-payment with a percentage right before it (“20% co-payment”) or within 40 characters after it, in the same sentence. “No co-payment”, “waived” and “not applicable” are skipped. The percentage is kept as text (it has no currency amount), so a comparison shows when two policies share costs differently.",
    confidence: "Medium",
    example: "Co-insurance: 10% of the bill after the deductible",
  },
  {
    id: "exclusion.section-bullet",
    category: "exclusion",
    title: "Bullet under an exclusions heading",
    description:
      "A bullet or numbered item (1., (a), 5.1) that sits under a heading or lead-in such as “exclusions”, “not covered”, “this policy does not cover:” or “we will not pay for … from:”.",
    confidence: "High",
    example: "• Cosmetic or aesthetic surgery",
  },
  {
    id: "exclusion.section-line",
    category: "exclusion",
    title: "Plain line under an exclusions heading",
    description: "A non-bulleted line under an exclusions heading, or each item of an inline list such as “Exclusions: war, nuclear risks”. A qualifier such as “unless …” stays with its item.",
    confidence: "Medium",
    example: "Injuries from professional sports are not payable.",
  },
  {
    id: "exclusion.sentence",
    category: "exclusion",
    title: "Exclusion wording outside a section",
    description:
      "A sentence anywhere in the document containing “not covered”, “excluded”, “we will not pay”, “does not cover”, “not be liable” and similar phrases.",
    confidence: "Medium",
    example: "Claims arising from war are excluded.",
  },
  {
    id: "waiting.keyword",
    category: "waiting",
    title: "Named waiting period",
    description:
      "A sentence with “waiting”, “qualifying”, “elimination”, “deferment”, “survival” or “cooling-off” and a duration. A phrase like “waiting period” scores High, other cue words Medium. A sentence is split at “;”, “but”, “however” and “whereas”, and each duration gets its own field with the topic nearest to it.",
    confidence: "High / Medium",
    example: "Waiting period for maternity: 12 months",
  },
  {
    id: "waiting.first-period",
    category: "waiting",
    title: "“Within the first N …”",
    description: "A sentence saying something applies “within / during the first N days, months or years”.",
    confidence: "Medium",
    example: "No claim is payable within the first 30 days of cover.",
  },
  {
    id: "waiting.none",
    category: "waiting",
    title: "No waiting period",
    description: "A clause saying there is “no waiting period”, “nil waiting period” or that the waiting period is waived. Other clauses of the same sentence are read on their own.",
    confidence: "Medium",
    example: "No waiting period applies to accidental injury.",
  },
  {
    id: "waiting.after",
    category: "waiting",
    title: "“After N … from inception”",
    description:
      "A duration after or from the policy start, inception or issue date, or wording such as “covered after 24 months” or “in force for 12 consecutive months”, in a sentence about claims or cover.",
    confidence: "Low",
    example: "Claims are payable after 90 days from the policy start date.",
  },
  {
    id: "renewal.date",
    category: "renewal",
    title: "Date next to a renewal cue",
    description:
      "A calendar date with a cue such as renewal, expiry, policy period, effective date, maturity or premium due in the same clause. A date with no cue of its own (a date of birth, an issue date) is skipped. Numeric dates are read day-first and marked Medium when ambiguous.",
    confidence: "High / Medium",
    example: "Renewal date: 31 December 2026",
  },
  {
    id: "renewal.grace",
    category: "renewal",
    title: "Grace period",
    description: "A duration in a sentence that mentions a grace period.",
    confidence: "High",
    example: "Grace period: 30 days after the premium due date",
  },
  {
    id: "renewal.terms",
    category: "renewal",
    title: "Renewal terms wording",
    description: "A sentence about automatic, guaranteed or annual renewal that has no date.",
    confidence: "Medium",
    example: "This policy renews automatically each year unless cancelled.",
  },
];

export const RULE_BY_ID: Record<string, RuleInfo> = Object.fromEntries(RULES.map((rule) => [rule.id, rule]));

export const STRONG_LIMIT_WORDS =
  /\b(sum (?:insured|assured)|limit|maximum|max|death benefit|benefit|annual|lifetime|sub-?limit|cover(?:age)? amount|insured amount|capped)\b/i;
export const WEAK_LIMIT_WORDS =
  /\b(up to|per (?:day|year|policy year|annum|claim|trip|visit|illness|disability|incident|item|person)|each|excess|deductible|co-?pay(?:ment)?|reimburs\w*|pays?|payable|cover(?:ed|s)?)\b/i;
export const PREMIUM_LABEL_OK = /\b(?:sum (?:insured|assured)|benefit|limit)\b/i;
export const PREMIUM_ONLY = /\b(premium|price|fee|charge)s?\b/i;

export const EXCLUSION_HEADING =
  /\b(exclusions?|not covered|not payable|(?:does|do|will|shall) not (?:cover|pay)|not be liable|what (?:is|are) not (?:covered|insured))\b/i;
export const EXCLUSION_SENTENCE =
  /\b(?:(?:is|are|will be|shall be) (?:not (?:be )?(?:covered|payable|eligible|insured)|excluded)|we (?:will|shall|do|does) not (?:pay|cover)|does not cover|do not cover|not be liable|(?:is|are) not liable|not covered|no (?:\w+ )?(?:cover|benefit)s? (?:is|are|will be) (?:payable|provided))\b/i;

export const WAITING_NAMED = /\b(waiting|qualifying|qualification|elimination|deferment|deferred|survival|exclusion period|cooling[- ]off|probation(?:ary)?)\b/i;
export const WAITING_PHRASE = /\bwaiting (?:period|time)\b/i;
export const WAITING_NONE = /\b(?:no|nil|zero) (?:waiting|qualifying)(?: period)?\b|\bwaiting period (?:is|are) (?:waived|nil|not applicable)\b/i;
export const WAITING_FIRST = /\b(?:within|during|in) the first\b/i;
export const WAITING_AFTER = new RegExp(
  "\\b(?:after|from)\\b[^.]{0,50}?(?:\\d+|one|two|three|six|twelve|thirty|sixty|ninety)[\\s-]*(?:day|week|month|year)s?[^.]{0,40}?\\b(?:inception|commencement|start|effective|policy (?:date|issue)|issue date|cover begins)\\b" +
    // "covered after 24 months" and "in force for 12 consecutive months"
    "|\\b(?:covered|payable|eligible|available|claimable)\\b[^.]{0,20}?\\bafter\\s+(?:a\\s+)?(?:period of\\s+)?(?:\\d+|one|two|three|four|five|six|nine|ten|twelve|eighteen|twenty-four|thirty|thirty-six|sixty|ninety)\\b" +
    "|\\b(?:in force|in effect)\\s+for\\b",
  "i",
);
/** Subject of a sentence such as "Pre-existing conditions are covered after 2 years". */
export const WAITING_SUBJECT = /^(?:the\s+)?(.{3,50}?)\s+(?:(?:is|are|will be|shall be|become|becomes)\s+)?(?:covered|payable|eligible|available|claimable)\b/i;
/** A waiting label that names no topic, so the value text is still needed to line it up in a comparison. */
export const GENERIC_WAITING_LABEL = /^(?:(?:waiting|qualifying|elimination|deferment|deferred|survival|cooling[- ]off)\s*)?(?:period|time)?$/i;
export const CO_SHARE = /\bco-?(insurance|pay(?:ment)?)\b/i;
export const CLAIM_CONTEXT = /\b(claim|cover|covered|benefit|payable|pay|treatment|condition)s?\b/i;

export const RENEWAL_CUE =
  /\b(renew\w*|expir\w*|due date|valid (?:until|till|to|through)|end date|maturity|policy period|period of (?:insurance|cover(?:age)?)|effective date|start date|commencement|inception|next premium due|premium due|policy term|cover(?:age)? ends)\b/i;
export const GRACE = /\bgrace period\b/i;
export const RENEWAL_TERMS = /\b(automatic(?:ally)? renew\w*|auto-?renew\w*|guaranteed renewab\w*|renewable (?:annually|yearly|each year)|renews? (?:automatically|annually|each year|every year)|lifelong renewab\w*|renewal (?:is|are) guaranteed)\b/i;

export const BULLET = /^\s*(?:[-•*·▪●◦–]|\(?\d{1,2}[.)]|\(?[a-z][.)]|\d{1,2}(?:\.\d{1,2}){1,3}(?=\s+[A-Z(]))\s+/;

/** Words that head a section; they are never the name of a policy. */
export const SECTION_KEYWORDS =
  /^(?:(?:general |policy |what is |the )?(?:exclusions?|schedule|summary|dates?|definitions?)|benefits?(?: schedule)?|coverage(?: limits)?|(?:coverage )?limits|waiting periods?|renewal|contents|table of contents|overview|important information)\s*:?$/i;

export const TYPE_KEYWORDS: Record<"health" | "life" | "travel", RegExp[]> = {
  health: [/\bhospital\w*/gi, /\binpatient\b|\bin-patient\b/gi, /\bsurg\w+/gi, /\bmedical\b/gi, /\boutpatient\b|\bout-patient\b/gi, /\bward\b/gi, /\bmaternity\b/gi],
  life: [/\bdeath benefit\b/gi, /\bsum assured\b/gi, /\bbeneficiar\w+/gi, /\bterm life\b|\bwhole life\b|\blife (?:insurance|assurance|cover)\b/gi, /\bterminal illness\b/gi, /\bpermanent disability\b|\bTPD\b/g, /\bsuicide\b/gi],
  travel: [/\btrip\b/gi, /\bbaggage\b|\bluggage\b/gi, /\bflight\b/gi, /\btravel\w*/gi, /\bdestination\b/gi, /\brepatriation\b|\bevacuation\b/gi, /\bcruise\b/gi],
};

export function confidenceRank(confidence: Confidence): number {
  return { low: 0, medium: 1, high: 2, verified: 3 }[confidence];
}
