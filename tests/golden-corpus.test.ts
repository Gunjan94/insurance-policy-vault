import { describe, expect, it } from "vitest";
import { extractFields } from "../src/lib/extract";

/**
 * Golden output for synthetic policy texts that look like real ones: schedules, prose, tables, numbered clauses.
 * Each row is "category|label|value" (amount and currency, days, or ISO date). A change in extractor output shows up here as a diff,
 * so update a row only after checking that the new output is the better reading of the text.
 * Categories: l = limit, w = waiting, r = renewal, e = exclusion.
 */
const GOLDEN: { name: string; text: string; expected: string[] }[] = [
  {
    name: "health-shield-style",
    text: `SHIELD PLUS HOSPITALISATION PLAN
Policy Schedule
Policy Number: HSP-2026-004821
Policy Period: 1 March 2026 to 28 February 2027
Plan: Private Hospital (Rider: Full)
Annual premium: S$1,845.60 payable yearly (inclusive of GST)

Section 1 - Benefits
1.1 Annual claim limit: S$1,500,000 per policy year.
1.2 Hospital room and board: Actual cost in a Private hospital, up to S$800 per day.
1.3 Surgical procedures: As charged, subject to Table of Surgical Procedures.
1.4 Pre-hospitalisation treatment: up to 180 days before admission.
1.5 Post-hospitalisation treatment: up to 365 days after discharge, maximum S$20,000.
1.6 Deductible: S$3,500 per policy year for Class A ward; S$2,000 for Class B1 ward.
1.7 Co-insurance: 5% of the portion of the bill above the deductible, capped at S$3,000 per policy year.

Section 2 - Waiting Periods
2.1 A waiting period of 30 days applies to all illnesses, except for accidental injury.
2.2 Pregnancy and childbirth: 10 months from the effective date.
2.3 Pre-existing conditions are covered only after 24 months of continuous coverage.

Section 3 - Exclusions
We will not pay for any claim arising directly or indirectly from:
(a) cosmetic or aesthetic surgery unless medically necessary;
(b) war, invasion, or acts of foreign enemies;
(c) self-inflicted injury or attempted suicide;
(d) injuries sustained while taking part in professional sports.

Section 4 - Renewal
This policy is renewable annually until age 99. Your next renewal date is 1 March 2027.
Grace period: 30 days after the premium due date.`,
    expected: [
      "r|Policy start date|2026-03-01",
      "r|Policy end date|2027-02-28",
      "l|Annual claim limit|1500000 SGD",
      "l|Hospital room and board|800 SGD",
      "l|Post-hospitalisation treatment|20000 SGD",
      "l|Deductible|3500 SGD",
      "l|Co-insurance|",
      "l|Co-insurance|3000 SGD",
      "w|Waiting period for all illnesses|30",
      "w|Waiting period for pre-existing conditions|720",
      "e|Section 3 - Exclusions|",
      "e|Section 3 - Exclusions|",
      "e|Section 3 - Exclusions|",
      "e|Section 3 - Exclusions|",
      "r|Renewal date|2027-03-01",
      "r|Grace period|30",
    ],
  },
  {
    name: "term-life",
    text: `TERM LIFE PROTECTOR 20
Policy Contract Summary

Policyholder: Tan Wei Ming
Date of birth: 15 June 1985
Date of issue: 12 January 2026
Policy effective date: 15 January 2026
Maturity date: 14 January 2046

Benefits
Death benefit: S$500,000
Total and Permanent Disability (TPD) benefit: S$500,000
Terminal Illness benefit: advance payment of 100% of the Death benefit
Critical Illness (accelerated): S$250,000, which reduces the Death benefit

Premium
Premium: S$62.30 per month payable monthly.
Premium due date: 15th of each month.
Grace period: 30 days from the premium due date.

Exclusions
- Suicide within 12 months from the Policy effective date or the date of reinstatement.
- Death resulting from participation in criminal acts.
- Death caused by war, whether declared or not.
- Aviation other than as a fare-paying passenger.

Free look period: 14 days from receipt of the policy contract.`,
    expected: [
      "r|Start date|2026-01-15",
      "r|Maturity date|2046-01-14",
      "l|Death benefit|500000 SGD",
      "l|Total and Permanent Disability (TPD) benefit|500000 SGD",
      "l|Critical Illness (accelerated)|250000 SGD",
      "r|Grace period|30",
      "e|Exclusions|",
      "e|Exclusions|",
      "e|Exclusions|",
      "e|Exclusions|",
    ],
  },
  {
    name: "travel-sg",
    text: `TRAVEL EASY - Silver Plan
Benefit Schedule

Benefit                                        Limit
Overseas medical expenses                      S$200,000
Emergency medical evacuation                   S$500,000
Trip cancellation                              S$5,000
Baggage loss or damage                         S$3,000
Baggage delay (6 hours or more)                S$300
Travel delay (per 6 hours)                     S$100
Personal accident (accidental death)           S$100,000
Loss of travel documents                       S$500

Excess: S$100 applies to each claim for overseas medical expenses.
Pre-existing medical conditions: Not covered.
Adventure sports: Not covered unless the Adventure Sports add-on is purchased.
Trip duration: maximum 90 days per trip.`,
    expected: [
      "l|Overseas medical expenses|200000 SGD",
      "l|Emergency medical evacuation|500000 SGD",
      "l|Trip cancellation|5000 SGD",
      "l|Baggage loss or damage|3000 SGD",
      "l|Baggage delay (6 hours or more)|300 SGD",
      "l|Travel delay (per 6 hours)|100 SGD",
      "l|Personal accident (accidental death)|100000 SGD",
      "l|Loss of travel documents|500 SGD",
      "l|Excess|100 SGD",
      "e|Exclusion wording|",
      "e|Exclusion wording|",
    ],
  },
  {
    name: "hospital-income",
    text: `HOSPITAL INCOME PLAN
Daily hospital cash benefit: S$200 per day of hospitalisation, up to a maximum of 365 days per policy year.
Intensive Care Unit (ICU): S$400 per day.
Convalescence benefit: S$100 per day for up to 30 days after discharge.
Surgery benefit: up to S$5,000 per surgery depending on the surgical procedure.
Accidental death benefit: 100% of Sum Insured, Sum Insured: S$50,000.
There is no waiting period for accidental hospitalisation. A waiting period of 30 days applies to hospitalisation due to sickness.
Renewal: Renewable up to age 80. Renewal premium may change at each renewal date.
Policy expiry date: 31 December 2026.`,
    expected: [
      "l|Daily hospital cash benefit|200 SGD",
      "l|Intensive Care Unit (ICU)|400 SGD",
      "l|Convalescence benefit|100 SGD",
      "l|Surgery benefit|5000 SGD",
      "l|Accidental death benefit|50000 SGD",
      "w|Waiting period for accidental hospitalisation|0",
      "r|Expiry date|2026-12-31",
    ],
  },
  {
    name: "indian-style",
    text: `Health Suraksha Policy
Sum Insured: Rs. 5,00,000 per policy year (floater)
Room rent limit: Rs. 5,000 per day
ICU charges: Rs. 10,000 per day
Co-payment: 20% on all claims for insured aged 61 years and above
Pre-existing diseases are covered after 36 months of continuous coverage.
Initial waiting period: 30 days (not applicable for accidents).
Specific waiting period: 24 months for cataract, hernia and joint replacement.
Policy period: 01/04/2026 to 31/03/2027
Premium: Rs. 18,450 per annum`,
    expected: [
      "l|Sum Insured|500000 INR",
      "l|Room rent limit|5000 INR",
      "l|Co-payment|",
      "w|Waiting period for pre-existing diseases|1080",
      "w|Initial waiting period|30",
      "w|Specific waiting period|720",
      "r|Policy start date|2026-04-01",
      "r|Policy end date|2027-03-31",
    ],
  },
  {
    name: "table-pipes",
    text: `| Benefit | Limit |
| --- | --- |
| Inpatient room & board | S$500 per day |
| Surgery | As charged |
| Outpatient specialist | S$80 per visit |
| Annual limit | S$200,000 |
| Waiting period | 30 days |
| Renewal date | 1 July 2027 |
| Pre-existing conditions | Not covered |`,
    expected: [
      "l|Inpatient room & board|500 SGD",
      "l|Outpatient specialist|80 SGD",
      "l|Annual limit|200000 SGD",
      "w|Waiting period|30",
      "r|Renewal date|2027-07-01",
      "e|Exclusion wording|",
    ],
  },
  {
    name: "personal-accident",
    text: `PERSONAL ACCIDENT PROTECTOR
Accidental death: S$250,000
Permanent total disability: S$250,000
Permanent partial disability: according to the Table of Benefits, up to S$250,000
Medical expenses due to accident: up to S$10,000 per accident
Weekly income benefit: S$1,000 per week for up to 104 weeks
Waiting period: nil for accidents
Policy period: From 3 May 2026 until 2 May 2027
Renewable: This policy will be automatically renewed unless you inform us 30 days before the expiry date.
Not covered: Pre-existing disabilities, suicide, motor racing, hazardous sports, and any act of war.`,
    expected: [
      "l|Accidental death|250000 SGD",
      "l|Permanent total disability|250000 SGD",
      "l|Permanent partial disability|250000 SGD",
      "l|Medical expenses due to accident|10000 SGD",
      "l|Weekly income benefit|1000 SGD",
      "r|Policy start date|2026-05-03",
      "r|Policy end date|2027-05-02",
      "r|Renewal terms|",
      "e|Not covered|",
      "e|Not covered|",
      "e|Not covered|",
      "e|Not covered|",
      "e|Not covered|",
    ],
  },
  {
    name: "maternity-rider",
    text: `Maternity Care Rider
This Rider provides benefits for pregnancy-related admissions. A waiting period of 10 months applies from the rider effective date. Normal delivery: up to S$3,500 per delivery. Caesarean section: up to S$6,000 per delivery. Newborn care: up to S$1,500 for the first 30 days. Complications of pregnancy: covered after 10 months, subject to a lifetime limit of S$15,000. Infertility treatment, surrogacy and elective termination are not covered. Rider premium: S$480 per year.`,
    expected: [
      "w|Waiting period|300",
      "l|Normal delivery|3500 SGD",
      "l|Caesarean section|6000 SGD",
      "l|Newborn care|1500 SGD",
      "l|Complications of pregnancy|15000 SGD",
      "w|Complications of pregnancy|300",
      "e|Exclusion wording|",
    ],
  },
  {
    name: "travel-annual-multi-trip",
    text: `ANNUAL MULTI-TRIP COVER
Each trip is covered for a maximum of 30 consecutive days.
Medical expenses overseas: SGD 500,000 for each Insured Person.
COVID-19 related medical expenses: SGD 100,000 (no waiting period).
Trip curtailment: SGD 8,000
Trip postponement: SGD 1,000
Home contents while travelling: SGD 2,000
Missed departure: SGD 600
Policy effective 1 Sep 2026, expiry 31 Aug 2027.
We do not cover any claim arising from travel to any country where the Ministry of Foreign Affairs has advised against all travel.`,
    expected: [
      "l|Medical expenses overseas|500000 SGD",
      "l|COVID-19 related medical expenses|100000 SGD",
      "w|COVID-19 related medical expenses|0",
      "l|Trip curtailment|8000 SGD",
      "l|Trip postponement|1000 SGD",
      "l|Home contents while travelling|2000 SGD",
      "l|Missed departure|600 SGD",
      "r|Expiry date|2027-08-31",
      "e|Exclusion wording|",
    ],
  },
  {
    name: "disability-income",
    text: `DISABILITY INCOME PROTECTOR
Monthly benefit: S$4,000 per month, up to age 65.
Elimination period: 90 days from the date of disability.
Benefit period: to age 65.
Total disability definition: unable to perform 3 of 6 activities of daily living.
Residual benefit: 50% of monthly benefit.
Premium: S$1,120 per year, reviewable every 5 years.
Policy anniversary date: 20 November.
Exclusions:
Disability arising from alcohol or drug abuse
Disability arising from pre-existing conditions
Disability from war`,
    expected: [
      "l|Monthly benefit|4000 SGD",
      "w|Elimination period|90",
      "e|Exclusions|",
      "e|Exclusions|",
      "e|Exclusions|",
    ],
  },
  {
    name: "dates-mixed",
    text: `Policy effective date: 1 January 2026
Date of birth of insured: 1 January 1990
Date of birth: 02/03/1988
Policy renewal date: 1st January 2027
Coverage ends on 31 December 2026.
Date of purchase: 5 Dec 2025
Premium due date: 15 Dec 2026
Claims must be reported within 30 days of the event; the policy lapses if the premium is not paid by the due date.
The policy was issued on 12/12/2025 and is valid until 11/12/2026.`,
    expected: [
      "r|Start date|2026-01-01",
      "r|Renewal date|2027-01-01",
      "r|Expiry date|2026-12-31",
      "r|Premium due date|2026-12-15",
      "r|Expiry date|2026-12-11",
    ],
  },
  {
    name: "life-multi-benefit-prose",
    text: `The Plan pays 100% of the Sum Assured upon death, TPD or diagnosis of any of 37 critical illnesses, whichever is earlier. After payment of a critical illness claim, the policy will terminate. Early critical illness: 25% of Sum Assured up to S$100,000. A 90-day waiting period applies for cancer, and a 365-day period applies to heart conditions. Premium waiver applies after 6 months of continuous disability. Suicide exclusion: 2 years. Policy term: 30 years, from 1 April 2026 to 31 March 2056.`,
    expected: [
      "l|Early critical illness|100000 SGD",
      "w|Waiting period for cancer|90",
      "w|Waiting period for heart conditions|365",
      "e|Suicide exclusion|",
      "r|Policy start date|2026-04-01",
      "r|Policy end date|2056-03-31",
    ],
  },
];

function summary(text: string): string[] {
  return extractFields(text).map((field) => {
    const value = field.amount !== undefined ? `${field.amount} ${field.currency}` : (field.days ?? field.isoDate ?? "");
    return `${field.category[0]}|${field.label}|${value}`;
  });
}

describe("golden extraction", () => {
  it.each(GOLDEN)("$name", ({ text, expected }) => {
    expect(summary(text)).toEqual(expected);
  });
});
