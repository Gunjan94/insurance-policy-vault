import type { Policy, PolicyField } from "./types";

/**
 * A "need" is something the user chose to look for. PolicyLens only reports whether the
 * extracted text mentions it and which questions to put to the insurer. It never says what to buy.
 */
export interface Need {
  id: string;
  label: string;
  group: "health" | "life" | "travel" | "general";
  pattern: RegExp;
  questions: string[];
}

export const NEED_GROUPS: { id: Need["group"]; label: string }[] = [
  { id: "health", label: "Health" },
  { id: "life", label: "Life" },
  { id: "travel", label: "Travel" },
  { id: "general", label: "Any policy" },
];

export const NEEDS: Need[] = [
  {
    id: "pre-existing",
    label: "Pre-existing conditions",
    group: "health",
    pattern: /pre-?existing|existing (condition|illness)/i,
    questions: ["How does the policy define a pre-existing condition, and what look-back period applies?", "Is cover for pre-existing conditions excluded permanently, or only for a set period?"],
  },
  {
    id: "maternity",
    label: "Maternity and childbirth",
    group: "health",
    pattern: /matern|pregnan|childbirth|newborn/i,
    questions: ["Which maternity and newborn costs are included, and what is the waiting period before they can be claimed?"],
  },
  {
    id: "outpatient",
    label: "Outpatient and specialist visits",
    group: "health",
    pattern: /out-?patient|specialist|clinic|consultation/i,
    questions: ["Are outpatient or specialist consultations covered, and is a referral or pre-authorisation needed?"],
  },
  {
    id: "day-surgery",
    label: "Day surgery",
    group: "health",
    pattern: /day surgery|day-case|surgical/i,
    questions: ["Is day surgery paid at the same rate as inpatient surgery, and what are the sub-limits?"],
  },
  {
    id: "cancer",
    label: "Cancer treatment",
    group: "health",
    pattern: /cancer|chemo|radiother|oncolog/i,
    questions: ["Which cancer treatments are covered (chemotherapy, radiotherapy, targeted drugs), and is there a separate annual or lifetime limit?"],
  },
  {
    id: "mental-health",
    label: "Mental health",
    group: "health",
    pattern: /mental|psychiatr|psycholog|counsell/i,
    questions: ["Are psychiatric or psychological treatments covered, and are inpatient and outpatient care treated differently?"],
  },
  {
    id: "dental",
    label: "Dental",
    group: "health",
    pattern: /\bdental|dentist|orthodont/i,
    questions: ["Is dental treatment covered only after an accident, or also for routine care? What is the limit per visit and per year?"],
  },
  {
    id: "room-class",
    label: "Hospital room class",
    group: "health",
    pattern: /room|ward|private hospital|class/i,
    questions: ["Which ward or room class is the limit based on, and what happens if a higher class is chosen?"],
  },
  {
    id: "overseas-treatment",
    label: "Treatment overseas",
    group: "health",
    pattern: /overseas|abroad|outside (?:singapore|the country|your country)|worldwide/i,
    questions: ["Is treatment outside the home country covered, and does it need prior approval?"],
  },
  {
    id: "death-benefit",
    label: "Death benefit amount",
    group: "life",
    pattern: /death benefit|sum assured|life cover/i,
    questions: ["Is the death benefit fixed, or does it change over the policy term? Are any amounts deducted before payout?"],
  },
  {
    id: "terminal-illness",
    label: "Terminal illness",
    group: "life",
    pattern: /terminal/i,
    questions: ["How is terminal illness defined, and is the benefit an advance on the death benefit or an additional amount?"],
  },
  {
    id: "tpd",
    label: "Total permanent disability",
    group: "life",
    pattern: /permanent disab|\btpd\b|total (?:and )?permanent/i,
    questions: ["What definition of total permanent disability applies, and until what age can it be claimed?"],
  },
  {
    id: "critical-illness",
    label: "Critical illness",
    group: "life",
    pattern: /critical illness|dread disease/i,
    questions: ["Which conditions count as a critical illness, and is cover paid in stages for early-stage conditions?"],
  },
  {
    id: "accidental-death",
    label: "Accidental death",
    group: "life",
    pattern: /accidental (?:death|dismember)|accident/i,
    questions: ["Is there an additional accidental death benefit, and which accidents are excluded?"],
  },
  {
    id: "suicide",
    label: "Suicide clause",
    group: "life",
    pattern: /suicide|self-?inflicted|self-?harm/i,
    questions: ["What suicide or self-inflicted injury clause applies, and for how long after the policy starts?"],
  },
  {
    id: "contestability",
    label: "Contestability and disclosure",
    group: "life",
    pattern: /contestab|non-?disclosure|misrepresent|disclos/i,
    questions: ["During what period can the insurer contest a claim for non-disclosure?"],
  },
  {
    id: "beneficiary",
    label: "Beneficiary changes",
    group: "life",
    pattern: /beneficiar|nominee|nominat/i,
    questions: ["How can beneficiaries be named or changed, and does a change need the insurer's consent?"],
  },
  {
    id: "trip-cancellation",
    label: "Trip cancellation",
    group: "travel",
    pattern: /trip cancel|cancellation/i,
    questions: ["Which reasons for cancelling a trip are accepted, and what proof is needed?"],
  },
  {
    id: "baggage",
    label: "Baggage and belongings",
    group: "travel",
    pattern: /baggage|luggage|personal (?:belongings|effects)/i,
    questions: ["What are the per-item and total limits for baggage, and are electronics or valuables sub-limited?"],
  },
  {
    id: "flight-delay",
    label: "Flight delay",
    group: "travel",
    pattern: /flight delay|travel delay|delayed (?:flight|departure)|departure delay/i,
    questions: ["After how many hours of delay does the benefit start, and what receipts are needed?"],
  },
  {
    id: "emergency-medical",
    label: "Emergency medical abroad",
    group: "travel",
    pattern: /emergency medical|overseas medical|medical expenses/i,
    questions: ["Is the medical limit per trip or per person, and does it include follow-up care after returning home?"],
  },
  {
    id: "evacuation",
    label: "Medical evacuation and repatriation",
    group: "travel",
    pattern: /evacuat|repatriat/i,
    questions: ["Who decides if evacuation is medically necessary, and is there an upper cost limit?"],
  },
  {
    id: "adventure",
    label: "Adventure and hazardous activities",
    group: "travel",
    pattern: /adventure|hazardous|extreme|dangerous (?:sport|activit)|diving|skiing|winter sport/i,
    questions: ["Which activities are treated as hazardous, and can they be covered by an add-on?"],
  },
  {
    id: "pandemic",
    label: "Pandemic and epidemic",
    group: "travel",
    pattern: /covid|pandemic|epidemic|quarantine/i,
    questions: ["Are pandemic-related cancellations, quarantine costs or treatment covered, and under what conditions?"],
  },
  {
    id: "liability",
    label: "Personal liability",
    group: "travel",
    pattern: /liabilit/i,
    questions: ["What is the personal liability limit, and does it cover legal costs?"],
  },
  {
    id: "renewal-terms",
    label: "Renewal terms",
    group: "general",
    pattern: /renew/i,
    questions: ["Is renewal guaranteed, and can the insurer change terms or premiums at renewal?"],
  },
  {
    id: "grace-period",
    label: "Grace period",
    group: "general",
    pattern: /grace/i,
    questions: ["How long is the grace period for a missed premium, and is cover in force during it?"],
  },
  {
    id: "free-look",
    label: "Free-look and cooling-off",
    group: "general",
    pattern: /free[- ]look|cooling[- ]off/i,
    questions: ["How many days do I have to cancel after receiving the policy, and what is refunded?"],
  },
  {
    id: "claims-process",
    label: "Claims process and deadlines",
    group: "general",
    pattern: /claim(?:s)? (?:procedure|process|form|notice|must be)|notify|notification|within \d+ days/i,
    questions: ["What is the deadline to notify a claim and to submit documents, and what happens if it is missed?"],
  },
  {
    id: "premium-changes",
    label: "Premium changes",
    group: "general",
    pattern: /premium (?:review|adjust|increase|revision)|repric|not guaranteed/i,
    questions: ["Are premiums guaranteed for the whole term, and how are changes notified?"],
  },
];

export const NEED_BY_ID: Record<string, Need> = Object.fromEntries(NEEDS.map((need) => [need.id, need]));

export type MatchStatus = "extracted" | "text-only" | "not-found";

export interface NeedResult {
  need: Need;
  policyId: string;
  limits: PolicyField[];
  exclusions: PolicyField[];
  waiting: PolicyField[];
  renewal: PolicyField[];
  status: MatchStatus;
  /** First sentence in the source text that mentions the need, when no field matched. */
  snippet: string;
}

export const STATUS_LABEL: Record<MatchStatus, string> = {
  extracted: "Found in extracted terms",
  "text-only": "Mentioned in text only",
  "not-found": "Not found in text",
};

function fieldText(field: PolicyField): string {
  return `${field.label} ${field.value} ${field.excerpt}`;
}

function snippetFor(rawText: string, pattern: RegExp): string {
  const sentences = rawText.split(/(?<=[.!?])\s+|\r?\n+/);
  const hit = sentences.find((sentence) => pattern.test(sentence));
  return hit ? hit.trim().slice(0, 180) : "";
}

export function evaluateNeed(need: Need, policy: Policy): NeedResult {
  const matches = policy.fields.filter((field) => need.pattern.test(fieldText(field)));
  const by = (category: PolicyField["category"]) => matches.filter((field) => field.category === category);
  const snippet = matches.length === 0 ? snippetFor(policy.rawText, need.pattern) : "";
  return {
    need,
    policyId: policy.id,
    limits: by("limit"),
    exclusions: by("exclusion"),
    waiting: by("waiting"),
    renewal: by("renewal"),
    status: matches.length > 0 ? "extracted" : snippet ? "text-only" : "not-found",
    snippet,
  };
}

export function evaluateChecklist(policies: Policy[], needIds: string[]): NeedResult[][] {
  const needs = needIds.map((id) => NEED_BY_ID[id]).filter((need): need is Need => Boolean(need));
  return needs.map((need) => policies.map((policy) => evaluateNeed(need, policy)));
}

export interface Question {
  policyId: string;
  policyName: string;
  needId: string | null;
  topic: string;
  text: string;
}

function short(text: string, max = 110): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max).trimEnd()}…` : clean;
}

/** Builds neutral questions to put to the insurer. They are phrased as questions, never as advice. */
export function buildQuestions(policies: Policy[], needIds: string[]): Question[] {
  const questions: Question[] = [];
  const seen = new Set<string>();
  const push = (policy: Policy, needId: string | null, topic: string, text: string) => {
    const key = `${policy.id}|${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    questions.push({ policyId: policy.id, policyName: policy.name, needId, topic, text });
  };

  for (const policy of policies) {
    for (const need of needIds.map((id) => NEED_BY_ID[id]).filter(Boolean)) {
      const result = evaluateNeed(need, policy);
      if (result.status === "not-found") {
        push(policy, need.id, need.label, `Does this policy cover ${need.label.toLowerCase()}? If so, what are the limit, sub-limits and any waiting period?`);
      } else if (result.status === "text-only") {
        push(policy, need.id, need.label, `The document mentions ${need.label.toLowerCase()} (“${short(result.snippet, 90)}”) but no limit or exclusion was extracted. Where is it defined and what conditions apply?`);
      } else {
        for (const field of result.exclusions.slice(0, 2)) {
          push(policy, need.id, need.label, `Exclusion wording: “${short(field.value)}”. Are there exceptions, and how is the condition defined?`);
        }
        for (const field of result.limits.slice(0, 2)) {
          push(policy, need.id, need.label, `Is the “${field.label}” figure (${short(field.value, 60)}) per claim, per year, per trip or lifetime, and are there sub-limits or co-payment?`);
        }
        for (const field of result.waiting.slice(0, 2)) {
          push(policy, need.id, need.label, `When does the waiting period “${short(field.label, 50)}” (${short(field.value, 40)}) start, and does it restart on renewal?`);
        }
      }
      if (result.status !== "not-found") need.questions.forEach((text) => push(policy, need.id, need.label, text));
    }
    const categories = new Set(policy.fields.map((field) => field.category));
    if (!categories.has("renewal")) push(policy, null, "Dates", "What are the policy start, end and renewal dates, and how will I be notified before renewal?");
    if (!categories.has("waiting")) push(policy, null, "Waiting periods", "Are there any waiting periods that apply to this policy? None were found in the document text.");
    if (!categories.has("exclusion")) push(policy, null, "Exclusions", "Please provide the full list of exclusions. None were found in the document text.");
    if (!categories.has("limit")) push(policy, null, "Limits", "Please provide the schedule of benefits and limits. No amounts were found in the document text.");
  }
  return questions;
}

export function questionsToText(questions: Question[]): string {
  const byPolicy = new Map<string, Question[]>();
  for (const question of questions) {
    byPolicy.set(question.policyName, [...(byPolicy.get(question.policyName) ?? []), question]);
  }
  return [...byPolicy.entries()]
    .map(([name, list]) => `${name}\n${list.map((q, index) => `${index + 1}. [${q.topic}] ${q.text}`).join("\n")}`)
    .join("\n\n");
}
