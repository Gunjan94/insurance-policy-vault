import type { Category } from "./types";

/** Maps free-text labels onto shared keys so equivalent items line up across policies. */
interface CanonicalRule {
  key: string;
  display: string;
  pattern: RegExp;
}

const CANONICAL: CanonicalRule[] = [
  { key: "grace", display: "Grace period", pattern: /grace/i },
  { key: "renewal-date", display: "Renewal date", pattern: /renewal date|renew date/i },
  { key: "expiry-date", display: "Expiry date", pattern: /expir|end date|policy end|maturity/i },
  { key: "start-date", display: "Start date", pattern: /start date|policy start|effective|commencement|inception/i },
  { key: "premium-due", display: "Premium due date", pattern: /premium due|due date/i },
  { key: "renewal-terms", display: "Renewal terms", pattern: /renewal terms|renewab/i },
  { key: "pre-existing", display: "Pre-existing conditions", pattern: /pre-?existing/i },
  { key: "maternity", display: "Maternity", pattern: /matern|pregnan|childbirth/i },
  { key: "critical-illness", display: "Critical illness", pattern: /critical illness|dread disease/i },
  { key: "terminal-illness", display: "Terminal illness", pattern: /terminal/i },
  { key: "disability", display: "Total permanent disability", pattern: /permanent disab|\btpd\b/i },
  { key: "accidental-death", display: "Accidental death", pattern: /accidental (death|dismember)|ad&d/i },
  { key: "suicide", display: "Suicide", pattern: /suicide|self-?harm/i },
  { key: "death-benefit", display: "Sum assured / death benefit", pattern: /sum (insured|assured)|death benefit|life cover|face amount/i },
  { key: "mental-health", display: "Mental health", pattern: /mental|psychiatr|psycholog/i },
  { key: "dental", display: "Dental", pattern: /\bdental|dentist/i },
  { key: "cancer", display: "Cancer treatment", pattern: /cancer|chemo|oncolog/i },
  { key: "icu", display: "Intensive care", pattern: /intensive care|\bicu\b/i },
  { key: "day-surgery", display: "Day surgery", pattern: /day surgery|day-case/i },
  { key: "surgery", display: "Surgery", pattern: /surg/i },
  { key: "room-board", display: "Hospital room and board", pattern: /room (and|&) board|hospital room|ward/i },
  { key: "outpatient", display: "Outpatient", pattern: /out-?patient|specialist consult|clinic/i },
  { key: "hospital", display: "Hospitalisation", pattern: /hospital|in-?patient/i },
  { key: "annual-limit", display: "Annual limit", pattern: /annual (claim )?limit|per policy year|yearly limit|overall annual/i },
  { key: "lifetime-limit", display: "Lifetime limit", pattern: /lifetime/i },
  { key: "copay", display: "Co-insurance / co-payment", pattern: /co-?pay|co-?insurance/i },
  { key: "excess", display: "Excess / deductible", pattern: /excess|deductible/i },
  { key: "trip-cancellation", display: "Trip cancellation", pattern: /trip cancel|cancellation/i },
  { key: "trip-interruption", display: "Trip interruption", pattern: /interruption|curtail/i },
  { key: "baggage", display: "Baggage", pattern: /baggage|luggage|personal (belongings|effects)/i },
  { key: "flight-delay", display: "Flight delay", pattern: /flight delay|travel delay|delayed (flight|departure)|departure delay/i },
  { key: "evacuation", display: "Evacuation / repatriation", pattern: /evacuat|repatriat/i },
  { key: "overseas-medical", display: "Overseas medical expenses", pattern: /overseas medical|emergency medical|medical expenses/i },
  { key: "liability", display: "Personal liability", pattern: /liabilit/i },
  { key: "adventure", display: "Adventure / hazardous sports", pattern: /adventure|hazardous|extreme|dangerous (sport|activit)/i },
  { key: "pandemic", display: "Pandemic / epidemic", pattern: /covid|pandemic|epidemic/i },
  { key: "war-terror", display: "War / terrorism", pattern: /\bwar\b|terror|civil unrest/i },
  { key: "cosmetic", display: "Cosmetic procedures", pattern: /cosmetic|aesthetic/i },
  { key: "general-waiting", display: "General waiting period", pattern: /general waiting|initial waiting|all illness|all conditions/i },
];

export interface CanonicalKey {
  key: string;
  display: string;
}

export function canonicalKey(label: string, category: Category): CanonicalKey {
  const rule = CANONICAL.find((item) => item.pattern.test(label));
  if (rule) return { key: rule.key, display: rule.display };
  const normalised = label.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return { key: `${category}:${normalised}`, display: label.trim() || "Untitled" };
}
