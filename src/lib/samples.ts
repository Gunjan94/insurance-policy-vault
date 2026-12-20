import { addDaysIso, todayIso } from "./parse";

/** Fictitious policy wording used for the demo. Dates are relative to "today" so renewals always look current. */
export interface SampleDefinition {
  id: string;
  title: string;
  template: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function renderDates(template: string, now: Date = new Date()): string {
  const base = todayIso(now);
  return template.replace(/\{\{(?:(iso|dmy):)?([+-]?\d+)\}\}/g, (_match, style: string | undefined, offset: string) => {
    const iso = addDaysIso(base, Number(offset));
    const [y, m, d] = iso.split("-");
    if (style === "iso") return iso;
    if (style === "dmy") return `${d}/${m}/${y}`;
    return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
  });
}

export const SAMPLES: SampleDefinition[] = [
  {
    id: "sample-health-a",
    title: "Shield Plus Hospital Plan",
    template: `Harbourline Shield Plus Hospital Plan
Policy name: Shield Plus Hospital Plan
Insurer: Harbourline Insurance Ltd
Policy number: HL-SP-884201
Sample document with fictitious wording. Not a real policy.

Policy schedule
Policy period: {{-320}} to {{45}}
Renewal date: {{45}}
Grace period: 30 days after the premium due date.
This policy renews automatically each year unless cancelled in writing.

Coverage limits
Annual limit: S$1,000,000 per policy year
Hospital room and board: up to S$300 per day in a private hospital ward
Intensive care unit: up to S$1,200 per day
Surgery: up to S$25,000 per surgical procedure
Outpatient cancer treatment: up to S$3,000 per month
Mental health inpatient treatment: up to S$5,000 per year
Dental treatment after accident: up to S$2,000 per year
Co-payment: 10% of each claim, capped at S$3,000 per policy year
Deductible: S$3,500 per policy year

Waiting periods
Waiting period for pre-existing conditions: 24 months
Waiting period for maternity: 12 months
Waiting period for all illness: 30 days
Waiting period for mental health treatment: 6 months
No waiting period applies to accidental injury.

General exclusions
The following are not covered:
- Cosmetic or aesthetic surgery
- Pre-existing conditions during the first 24 months
- Injuries from hazardous or professional sports
- Self-inflicted injury or attempted suicide
- War, terrorism or civil unrest
- Fertility treatment
- Treatment outside Singapore except in an emergency
`,
  },
  {
    id: "sample-health-b",
    title: "CareEssential Health Plan",
    template: `Crestview CareEssential Health Plan
Policy name: CareEssential Health Plan
Insurer: Crestview Mutual Insurance Pte Ltd
Policy number: CV-CE-117453
Sample document with fictitious wording. Not a real policy.

Benefits
The overall annual limit is S$600,000 for each policy year.
Room and board costs are limited to S$200 per day in a standard ward.
Intensive care is covered up to S$900 per day.
Surgery is covered up to S$20,000 per procedure.
Mental health treatment is covered up to S$3,000 per year.
Outpatient specialist consultations: S$150 per visit, up to 20 visits per year.
The maximum co-payment is S$2,000 per policy year.

Waiting periods
A waiting period of 12 months applies to pre-existing conditions.
A waiting period of 30 days applies to all illnesses.
No benefit is payable for maternity expenses incurred within the first 10 months of cover.
There is no waiting period for accidental injury.

What is not covered
We will not pay for:
• Cosmetic surgery
• Dangerous sports such as scuba diving or skiing
• Suicide or self-inflicted injury
• War, terrorism or civil unrest
• Experimental treatment
• Routine dental treatment

Dates and renewal
Policy period: {{iso:-100}} to {{iso:20}}
Expiry date: {{iso:20}}
Renewal is guaranteed up to age 85, subject to a premium review each year.
`,
  },
  {
    id: "sample-life",
    title: "TermSecure 20 Level Term Life",
    template: `Evergreen TermSecure 20 Level Term Life
Policy name: TermSecure 20 Level Term Life
Insurer: Evergreen Life Assurance Co. Ltd
Policy number: EV-TS-552019
Sample document with fictitious wording. Not a real policy.

Benefits
Death benefit: S$500,000 payable to the nominated beneficiary.
Terminal illness benefit: up to S$500,000 as an advance of the death benefit.
Total permanent disability benefit: S$500,000 as an advance of the death benefit.
Accidental death benefit: an additional S$250,000.
Critical illness benefit: up to S$150,000 as an accelerated payment.

Waiting periods
Waiting period for critical illness claims: 90 days from the policy start date.
Survival period for critical illness: 30 days after diagnosis.
Suicide exclusion period: 12 months from the policy start date.

Exclusions
- Suicide within 12 months of the policy start date
- Death caused by hazardous activities such as base jumping
- Death while committing a criminal act
- Death resulting from war, whether declared or not
- Undisclosed pre-existing medical conditions at the time of application

Policy dates
Policy period: {{dmy:-400}} to {{dmy:6830}}
Next premium due date: {{25}}
Grace period: 30 days after the premium due date.
This policy is guaranteed renewable until age 65.
`,
  },
  {
    id: "sample-travel",
    title: "Nomad Voyager Single Trip",
    template: `Skybridge Nomad Voyager Single Trip Cover
Policy name: Nomad Voyager Single Trip
Insurer: Skybridge General Insurance Ltd
Policy number: SB-NV-330871
Sample document with fictitious wording. Not a real policy.

Benefits
Emergency medical expenses overseas: up to S$500,000 per insured person
Medical evacuation and repatriation: up to S$1,000,000
Trip cancellation: up to S$10,000 per trip
Trip interruption: up to S$7,500
Baggage and personal belongings: up to S$3,000, maximum S$500 per item
Flight delay: S$100 for every 6 hours of delay, up to S$600
Personal liability: up to S$1,000,000
Excess: S$100 per claim applies to baggage claims

Waiting periods
Waiting period for pandemic-related cancellation: 14 days after purchase
No waiting period applies to emergency medical expenses.

Not covered
- Adventure sports such as skiing, bungee jumping or diving below 30 metres
- Travel against medical advice
- Pandemic or epidemic related costs, except where stated in the schedule
- Pre-existing medical conditions
- Loss of cash or unattended baggage
- War, terrorism or civil unrest

Trip dates
Policy period: {{10}} to {{24}}
Cover ends on the return date or {{24}}, whichever is earlier.
`,
  },
];

export function sampleText(sample: SampleDefinition, now: Date = new Date()): string {
  return renderDates(sample.template, now);
}
