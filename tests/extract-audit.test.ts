import { describe, expect, it } from "vitest";
import { applyFieldEdit } from "../src/lib/edit";
import { detectPolicyName, extractFields, segmentText } from "../src/lib/extract";
import { RULES } from "../src/lib/rules";
import type { PolicyField } from "../src/lib/types";

const of = (fields: PolicyField[], category: PolicyField["category"]) => fields.filter((field) => field.category === category);
const pairs = (fields: PolicyField[]) => fields.map((field) => [field.label, field.days ?? field.amount ?? field.isoDate]);

describe("waiting periods", () => {
  it("F1: a 'no waiting period ... but' clause does not hide the 30-day period", () => {
    const fields = of(extractFields("There is no waiting period for accidents but a 30-day waiting period applies to illness."), "waiting");
    expect(pairs(fields)).toEqual([
      ["Waiting period for accidents", 0],
      ["Waiting period for illness", 30],
    ]);
  });

  it("F1: splits on however, whereas and semicolons as well", () => {
    for (const joiner of ["; however,", ", whereas", ";"]) {
      const text = `No waiting period applies to accidents${joiner} a 30-day waiting period applies to illness.`;
      expect(of(extractFields(text), "waiting").map((field) => field.days), joiner).toEqual([0, 30]);
    }
  });

  it("F8: emits one field per duration with the nearest topic", () => {
    const fields = of(extractFields("Waiting period: 30 days for illness and 9 months for maternity."), "waiting");
    expect(pairs(fields)).toEqual([
      ["Waiting period for illness", 30],
      ["Waiting period for maternity", 270],
    ]);
  });

  it("F8: pairs each duration with its own topic across a semicolon", () => {
    const fields = of(extractFields("Waiting period of 30 days applies; 365-day waiting period for pre-existing conditions"), "waiting");
    expect(pairs(fields)).toEqual([
      ["Waiting period", 30],
      ["Waiting period for pre-existing conditions", 365],
    ]);
  });

  it("F8: reads 'covered after N months' and 'in force for N months'", () => {
    const covered = extractFields("Pre-existing conditions are covered after 24 months of continuous coverage.");
    expect(covered).toHaveLength(1);
    expect(covered[0]).toMatchObject({ category: "waiting", label: "Waiting period for pre-existing conditions", days: 720, ruleId: "waiting.after", confidence: "low" });
    const inForce = extractFields("Maternity benefits are payable only after the policy has been in force for 12 consecutive months.");
    expect(inForce).toHaveLength(1);
    expect(inForce[0]).toMatchObject({ category: "waiting", label: "Waiting period for maternity benefits", days: 360 });
  });

  it("F9: drops the leading article from a waiting label", () => {
    const [field] = extractFields("A 30-day waiting period applies to all illnesses.");
    expect(field).toMatchObject({ label: "Waiting period for all illnesses", days: 30 });
  });

  it("F9: does not turn a whole clause into the label", () => {
    const fields = of(extractFields("Pre-existing conditions are covered after 2 years; they are not covered in the first 2 years."), "waiting");
    expect(fields.map((field) => field.label)).toContain("Waiting period for pre-existing conditions");
    expect(fields.some((field) => /are covered$/.test(field.label))).toBe(false);
  });

  it("F9: joins a word split across a line break so the label keeps 'Pre-existing'", () => {
    const [field] = extractFields("Pre-\nexisting conditions: waiting period of 12 months");
    expect(field).toMatchObject({ label: "Pre-existing conditions", days: 360 });
  });

  it("F13: reads yr, yrs, mth, mths and decimal counts", () => {
    expect(of(extractFields("Waiting period for cancer: 1 yr"), "waiting")[0]).toMatchObject({ days: 365 });
    expect(of(extractFields("Waiting period: 3 mths for specified illnesses"), "waiting")[0]).toMatchObject({ days: 90 });
    expect(of(extractFields("Waiting period: 1.5 years"), "waiting")[0]).toMatchObject({ days: 540 });
  });
});

describe("limits and money", () => {
  it("F2: reads Indian digit grouping", () => {
    const [rs] = extractFields("Sum insured: Rs. 5,00,000");
    expect(rs).toMatchObject({ amount: 500_000, currency: "INR", confidence: "high" });
    const [inr] = extractFields("Sum insured: INR 5,00,000 per year");
    expect(inr).toMatchObject({ amount: 500_000, currency: "INR" });
  });

  it("F2: reads unambiguous dot-grouped and European amounts", () => {
    expect(extractFields("Medical expenses: up to EUR 30.000,00 per person")[0]).toMatchObject({ amount: 30_000, currency: "EUR" });
    expect(extractFields("Annual limit: S$1.000.000")[0]).toMatchObject({ amount: 1_000_000, currency: "SGD" });
  });

  it("F2: leaves ambiguous groupings unset with low confidence instead of guessing", () => {
    for (const text of ["Annual limit: S$100 000", "Annual limit: S$1.000", "Annual limit: S$30,00"]) {
      const [field] = extractFields(text);
      expect(field.amount, text).toBeUndefined();
      expect(field.confidence, text).toBe("low");
    }
  });

  it("F2: editing a value to an ambiguous amount clears the number", () => {
    const [field] = extractFields("Annual limit: S$1,000,000 per policy year");
    expect(applyFieldEdit(field, { value: "S$100 000" })).toMatchObject({ amount: undefined, currency: undefined });
    expect(applyFieldEdit(field, { value: "Rs. 5,00,000" })).toMatchObject({ amount: 500_000, currency: "INR" });
  });

  it("F3: reads a PDF.js table where each row is 'label   value'", () => {
    const text =
      "Gold Travel and Health Policy - Policy Schedule, a fictional table test document \nBenefit   Limit\nAnnual Limit   S$100,000\nBaggage   S$3,000\nTrip cancellation   S$5,000\nWaiting period   30 days\nMaternity waiting period   10 months\nRenewal date   1 Mar 2027\nPre-existing conditions   Not covered ";
    const fields = extractFields(text);
    expect(fields).toHaveLength(7);
    expect(of(fields, "limit").map((field) => [field.label, field.amount])).toEqual([
      ["Annual Limit", 100_000],
      ["Baggage", 3_000],
      ["Trip cancellation", 5_000],
    ]);
    expect(of(fields, "waiting").map((field) => [field.label, field.days])).toEqual([
      ["Waiting period", 30],
      ["Maternity waiting period", 300],
    ]);
    expect(of(fields, "renewal")[0]).toMatchObject({ label: "Renewal date", isoDate: "2027-03-01" });
    expect(of(fields, "exclusion")[0].value).toContain("Pre-existing conditions");
  });

  it("F3: reads tab and pipe separated rows and strips the pipe from labels", () => {
    const fields = extractFields("Annual Limit\tS$100,000\nRoom and Board | S$300 per day\n| Baggage | S$3,000 |");
    expect(of(fields, "limit").map((field) => [field.label, field.amount])).toEqual([
      ["Annual Limit", 100_000],
      ["Room and Board", 300],
      ["Baggage", 3_000],
    ]);
  });

  it("F3: pairs a label line with the value line that follows it", () => {
    const fields = extractFields("Annual Limit\nS$100,000\nRoom and Board\nS$300 per day\nWaiting Period\n30 days\nRenewal Date\n01 Mar 2027");
    expect(of(fields, "limit").map((field) => [field.label, field.amount])).toEqual([
      ["Annual Limit", 100_000],
      ["Room and Board", 300],
    ]);
    expect(of(fields, "waiting")[0]).toMatchObject({ label: "Waiting Period", days: 30 });
    expect(of(fields, "renewal")[0]).toMatchObject({ label: "Renewal date", isoDate: "2027-03-01" });
  });

  it("F7: a premium is never stored as a limit", () => {
    expect(extractFields("Annual premium: S$1,250 payable yearly")).toHaveLength(0);
    expect(extractFields("S$1,250 annual premium")).toHaveLength(0);
  });

  it("F7: a limit that sits next to a premium keeps its own value", () => {
    const fields = extractFields("Sum insured: S$100,000. Premium: S$1,250 per year.");
    expect(fields).toHaveLength(1);
    expect(fields[0]).toMatchObject({ label: "Sum insured", value: "S$100,000", amount: 100_000 });
  });

  it("F10: splits a semicolon list that holds two currency amounts", () => {
    const fields = extractFields("Trip cancellation: up to €5,000 per insured person; baggage: £1,500.");
    expect(fields.map((field) => [field.label, field.amount, field.currency])).toEqual([
      ["Trip cancellation", 5_000, "EUR"],
      ["Baggage", 1_500, "GBP"],
    ]);
  });

  it("F10: reads an amount split from its currency symbol by a line wrap", () => {
    expect(extractFields("Annual limit: S$\n100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
  });

  it("F10: reads 'S $' and 'SGD$' as Singapore dollars", () => {
    expect(extractFields("Annual limit: S $100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
    expect(extractFields("Annual limit: SGD$100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
  });

  it("F11: reads co-insurance and co-payment percentages as a field", () => {
    const capped = extractFields("Co-insurance: 10% of the bill after deductible, capped at S$3,000 per policy year.");
    expect(capped[0]).toMatchObject({ category: "limit", ruleId: "limit.percent", label: "Co-insurance" });
    expect(capped[0].amount).toBeUndefined();
    expect(capped[0].value).toMatch(/^10%/);
    expect(capped[1]).toMatchObject({ label: "Co-insurance", amount: 3_000 });
    expect(extractFields("Co-insurance 10% applies after the deductible.")[0]).toMatchObject({ ruleId: "limit.percent", label: "Co-insurance" });
    expect(extractFields("You pay 20% co-payment of each claim.")[0]).toMatchObject({ ruleId: "limit.percent", label: "Co-payment", value: "20% co-payment of each claim" });
  });

  it("F11: a very long run of digits next to a co-insurance cue is read in linear time", () => {
    expect(of(extractFields(`co-insurance ${"1".repeat(200_000)}%`), "limit")).toHaveLength(1);
  });

  it("F11: other percentages are not read as co-insurance", () => {
    expect(of(extractFields("Interest of 5% is added to late premiums."), "limit")).toHaveLength(0);
  });
});

describe("exclusions", () => {
  const values = (text: string) => of(extractFields(text), "exclusion").map((field) => field.value);

  it("F4: 'does not cover' introduces a list", () => {
    expect(values("This policy does not cover:\n- war\n- nuclear risks\n- cosmetic surgery")).toEqual(["war", "nuclear risks", "cosmetic surgery"]);
  });

  it("F4: an intro line under a heading keeps the list and is not itself an item", () => {
    const fields = of(extractFields("General Exclusions\nWe do not cover:\n(a) war\n(b) nuclear"), "exclusion");
    expect(fields.map((field) => field.value)).toEqual(["war", "nuclear"]);
    expect(fields[0]).toMatchObject({ ruleId: "exclusion.section-bullet", label: "General Exclusions" });
  });

  it("F4: a long 'we will not pay ... from:' intro introduces a numbered list", () => {
    expect(values("We will not pay for any claim arising directly or indirectly from:\n1. war\n2. nuclear risks\n3. cosmetic surgery")).toEqual(["war", "nuclear risks", "cosmetic surgery"]);
  });

  it("F4: reads an inline list after 'Exclusions:'", () => {
    expect(values("Exclusions: war, nuclear risks, and suicide within 12 months.")).toEqual(["war", "nuclear risks", "suicide within 12 months"]);
  });

  it("F4: reads 'not be liable' wording", () => {
    expect(values("We shall not be liable for any claim arising from pre-existing conditions.")).toHaveLength(1);
  });

  it("F4: strips 5.1 style clause numbers", () => {
    expect(values("SECTION 5: EXCLUSIONS\n5.1 We will not pay for any loss arising from war.\n5.2 We will not pay for cosmetic surgery.\n5.3 Claims arising from pre-existing conditions.")).toEqual([
      "We will not pay for any loss arising from war",
      "We will not pay for cosmetic surgery",
      "Claims arising from pre-existing conditions",
    ]);
  });

  it("F4: does not read a leading decimal as a clause number", () => {
    expect(segmentText("Sum insured\n2.5 times annual salary")[0].text).toBe("2.5 times annual salary");
  });
});

describe("renewal dates", () => {
  it("F5: a date of birth is not a renewal date", () => {
    const fields = extractFields("Date of birth: 12 May 1980. Policy renews on 1 Jan 2027.");
    expect(pairs(fields)).toEqual([["Renewal date", "2027-01-01"]]);
  });

  it("F5: a date with no cue in its own clause is skipped, and Start/End is not guessed by position", () => {
    const fields = extractFields("Date of issue: 5 Jan 2026. Policy effective date: 6 Jan 2026.");
    expect(pairs(fields)).toEqual([["Start date", "2026-01-06"]]);
  });

  it("F5: still reads start and end from a policy period", () => {
    expect(pairs(extractFields("Policy period: 1 March 2026 to 28 February 2027"))).toEqual([
      ["Policy start date", "2026-03-01"],
      ["Policy end date", "2027-02-28"],
    ]);
  });
});

describe("policy name", () => {
  it("F16: skips section keywords when guessing the name", () => {
    expect(detectPolicyName('=HYPERLINK("http://x","y")\nAnnual limit: S$100,000 per policy year\nExclusions\n- war', "formula")).toBe("formula");
    expect(detectPolicyName("Benefits\nGold Travel Plan\nBaggage: S$3,000", "x")).toBe("Gold Travel Plan");
  });
});

describe("rule catalogue", () => {
  it("F11: lists every rule id the extractor can emit", () => {
    const ids = RULES.map((rule) => rule.id);
    expect(ids).toContain("limit.percent");
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(14);
  });
});
