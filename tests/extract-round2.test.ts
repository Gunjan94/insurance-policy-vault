import { describe, expect, it } from "vitest";
import { comparePolicies } from "../src/lib/compare";
import { extractFields, extractPolicy, segmentText } from "../src/lib/extract";
import type { PolicyField } from "../src/lib/types";

const of = (fields: PolicyField[], category: PolicyField["category"]) => fields.filter((field) => field.category === category);
const labels = (fields: PolicyField[]) => fields.map((field) => field.label);

describe("round 2: regressions from the first rewrite", () => {
  it("N1: a line ending in 'years', 'hours', 'term' or 'form' does not swallow the next numbered clause", () => {
    const fields = of(extractFields("1. Coverage term: 20 years\n2. Death benefit: S$100,000\n3. Premium: S$50 per month"), "limit");
    expect(fields.map((field) => [field.label, field.amount])).toEqual([["Death benefit", 100_000]]);
    for (const ending of ["10 hours", "the term", "this form", "5 years"]) {
      const text = segmentText(`1. Waiting ${ending}\n2. Baggage limit: S$3,000`).map((segment) => segment.text);
      expect(text, ending).toEqual([`Waiting ${ending}`, "Baggage limit: S$3,000"]);
    }
  });

  it("N1: a real currency symbol at the end of a line still joins the amount on the next line", () => {
    expect(extractFields("Annual limit: Rs.\n5,00,000")[0]).toMatchObject({ amount: 500_000, currency: "INR" });
    expect(extractFields("Annual limit: S$\n100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
  });

  it("N2: a percentage far from the co-payment cue is not a co-payment", () => {
    const cases: [string, string[]][] = [
      ["Our fund returned 6.5% last year. Co-payment is S$15 per visit.", []],
      ["A 10% discount applies to online purchases. Co-insurance applies as set out in the Schedule.", []],
      ["Co-payment: S$20 per visit. GST at 9% is included.", []],
      ["You pay 20% of the claim for outpatient treatment. There is no co-payment for inpatient treatment.", []],
      ["Co-insurance is not applicable to Class C wards, for which we reimburse 100% of the bill.", []],
      ["Co-insurance is not applicable to Class C wards, we reimburse 100%", []],
    ];
    for (const [text] of cases) {
      expect(
        extractFields(text).filter((field) => field.ruleId === "limit.percent"),
        text,
      ).toEqual([]);
    }
  });

  it("N2: a percentage next to the cue is still read", () => {
    const labelled = extractFields("Co-payment of 10% does not apply to emergency treatment.").find((field) => field.ruleId === "limit.percent");
    expect(labelled).toMatchObject({ label: "Co-payment" });
    const waived = extractFields("Co-payment: waived for inpatient treatment, 10% for outpatient.").filter((field) => field.ruleId === "limit.percent");
    expect(waived).toEqual([]);
  });

  it("N3: a connector before 'a waiting period' is not part of the label, so the row pairs in a comparison", () => {
    const text = "A waiting period of 90 days applies to all benefits; moreover, a waiting period of 12 months applies to maternity benefits.";
    const waiting = of(extractFields(text), "waiting");
    expect(labels(waiting)).toContain("Waiting period for maternity benefits");
    expect(waiting.some((field) => /moreover/i.test(field.label))).toBe(false);
    for (const connector of ["moreover,", "also,", "and", "in addition,", "furthermore,"]) {
      const fields = of(extractFields(`A waiting period of 30 days applies to illness; ${connector} a waiting period of 12 months applies to maternity.`), "waiting");
      expect(fields.map((field) => field.label), connector).toEqual(["Waiting period for illness", "Waiting period for maternity"]);
    }
    const a = extractPolicy("Waiting period for maternity: 10 months", { sourceName: "a.txt", sourceKind: "txt" });
    const b = extractPolicy("Plan text; moreover, a waiting period of 12 months applies to maternity.", { sourceName: "b.txt", sourceKind: "txt" });
    const rows = comparePolicies([a, b]).rows.filter((row) => row.category === "waiting");
    expect(rows).toHaveLength(1);
    expect(rows[0].cells.every((cell) => cell !== null)).toBe(true);
  });

  it("N4: an inline exclusion qualifier stays with its item", () => {
    const values = (text: string) => of(extractFields(text), "exclusion").map((field) => field.value);
    expect(values("Not covered: any treatment received outside Singapore, unless due to emergency.")).toEqual(["any treatment received outside Singapore, unless due to emergency"]);
    expect(values("Exclusions: treatment of any condition, whether or not pre-existing, and any consequences thereof")).toEqual([
      "treatment of any condition, whether or not pre-existing",
      "any consequences thereof",
    ]);
    expect(values("Exclusions: war; nuclear risks, unless declared; cosmetic surgery, including reversal")).toEqual(["war", "nuclear risks, unless declared", "cosmetic surgery, including reversal"]);
  });

  it("N5: a plain line with a labelled amount ends an exclusion lead-in and is read as a limit", () => {
    const text = "We will not pay for loss of baggage except as follows:\nBaggage limit: S$3,000\nBaggage delay: S$300";
    const fields = extractFields(text);
    expect(of(fields, "exclusion")).toHaveLength(0);
    expect(of(fields, "limit").map((field) => [field.label, field.amount])).toEqual([
      ["Baggage limit", 3_000],
      ["Baggage delay", 300],
    ]);
    const mixed = extractFields("This policy does not cover:\nTreatment outside Singapore.\nThe maximum limit is S$100,000.");
    expect(of(mixed, "exclusion").map((field) => field.value)).toEqual(["Treatment outside Singapore"]);
    expect(of(mixed, "limit").map((field) => field.amount)).toEqual([100_000]);
  });

  it("N5: a plain exclusion line that mentions an amount stays an exclusion", () => {
    const fields = extractFields("This policy does not cover:\nClaims under S$500 are not payable.\nWar.");
    expect(of(fields, "exclusion")).toHaveLength(2);
    expect(of(fields, "limit")).toHaveLength(0);
  });

  it("N5b: a semicolon part that yields no field is appended to the previous value", () => {
    const deductible = of(extractFields("Deductible: S$3,500 (Class A); S$2,000 (Class B1)"), "limit");
    expect(deductible).toHaveLength(1);
    expect(deductible[0]).toMatchObject({ label: "Deductible", amount: 3_500, value: "S$3,500 (Class A); S$2,000 (Class B1)" });
    const baggage = of(extractFields("Baggage: S$1,000 per item; S$3,000 in total"), "limit");
    expect(baggage).toHaveLength(1);
    expect(baggage[0]).toMatchObject({ label: "Baggage", amount: 1_000, value: "S$1,000 per item; S$3,000 in total" });
  });

  it("N5c: double spaces inside ordinary text do not make a table row", () => {
    const first = (text: string) => extractFields(text)[0];
    expect(first("Annual  limit: S$100,000")).toMatchObject({ label: "Annual limit", amount: 100_000 });
    expect(first("The maximum  benefit is S$100,000 per policy year.")).toMatchObject({ label: "Maximum benefit", amount: 100_000 });
    expect(first("Annual  Limit   :   S$ 150 ,000").label).toBe("Annual Limit");
    const dental = extractFields("We will pay  S$5,000 for dental treatment per policy year.")[0];
    expect(dental.label).not.toBe("We will pay");
    expect(dental.confidence).not.toBe("high");
    expect(extractFields("Dental treatment is covered up to  S$5,000.")[0].label).not.toBe("Dental treatment is covered up to");
  });

  it("N5c: real two-column rows still work, including 'up to' and a not-covered verdict", () => {
    const fields = extractFields("Room and board   up to S$300 per day\nPolicy Period   1 March 2026 to 28 February 2027\nCosmetic surgery   Not covered");
    expect(of(fields, "limit").map((field) => [field.label, field.amount])).toEqual([["Room and board", 300]]);
    expect(of(fields, "renewal").map((field) => field.label)).toEqual(["Policy start date", "Policy end date"]);
    expect(of(fields, "exclusion")).toHaveLength(1);
  });

  it("N8: a table row with two value cells is skipped instead of merged", () => {
    const fields = extractFields("Standard  B1  S$1,000,000  S$2,000");
    expect(fields.every((field) => !(field.label === "Standard" && /S\$2,000/.test(field.value)))).toBe(true);
    expect(segmentText("Standard  B1  S$1,000,000  S$2,000")[0].text).toBe("Standard B1 S$1,000,000 S$2,000");
  });

  it("N7: a date is not tied to a cue that comes later in the clause", () => {
    const fields = of(extractFields("The policy was issued on 12/12/2025 and is valid until 11/12/2026."), "renewal");
    expect(fields.map((field) => [field.label, field.isoDate])).toEqual([["Expiry date", "2026-12-11"]]);
    const adjacent = of(extractFields("Final day: 31 December 2026 (expiry) for this plan."), "renewal");
    expect(adjacent.map((field) => field.isoDate)).toEqual(["2026-12-31"]);
    const later = of(extractFields("Policy effective 1 Sep 2026, expiry 31 Aug 2027."), "renewal");
    expect(later.map((field) => [field.label, field.isoDate])).toEqual([["Expiry date", "2027-08-31"]]);
  });

  it("N9: a longer unit followed by a shorter one is one duration", () => {
    const wait = (text: string) => of(extractFields(text), "waiting").map((field) => [field.label, field.days]);
    expect(wait("Waiting period of 1 year, 6 months for maternity")).toEqual([["Waiting period for maternity", 540]]);
    expect(wait("Waiting period: 3 months and 2 weeks")).toEqual([["Waiting period", 104]]);
    expect(wait("Waiting period: 30 days for illness and 9 months for maternity")).toHaveLength(2);
    expect(wait("Waiting period: 9 months for maternity and 30 days for illness")).toHaveLength(2);
  });

  it("N10: a restated waiting period is one field, and a surrender value is not a waiting period", () => {
    const twice = of(extractFields("Pre-existing conditions are covered after 2 years; they are not covered in the first 2 years."), "waiting");
    expect(twice).toHaveLength(1);
    expect(twice[0]).toMatchObject({ label: "Waiting period for pre-existing conditions", days: 730 });
    const keep = of(extractFields("Waiting period: 30 days for illness and 30 days for accident."), "waiting");
    expect(keep).toHaveLength(2);
    expect(of(extractFields("Surrender value: after the policy has been in force for 3 consecutive years, a cash value will be payable."), "waiting")).toHaveLength(0);
  });
});

describe("round 2: units in a comparison", () => {
  const limit = (text: string) => extractPolicy(text, { sourceName: "p.txt", sourceKind: "txt" });
  const differs = (a: string, b: string) => comparePolicies([limit(a), limit(b)]).rows.filter((row) => row.category === "limit").map((row) => row.differs);

  it("N6: yearly, p.a., month, week, admission, accident and delivery are units", () => {
    expect(differs("Dental: S$500 yearly", "Dental: S$500 per day")).toEqual([true]);
    expect(differs("Dental: S$500 p.a.", "Dental: S$500 per policy year")).toEqual([false]);
    expect(differs("Dental: S$500 per month", "Dental: S$500 per week")).toEqual([true]);
    expect(differs("Surgery: S$150 per accident", "Surgery: S$150 per hospital admission")).toEqual([true]);
    expect(differs("Normal delivery: S$3,500 per delivery", "Normal delivery: S$3,500 per claim")).toEqual([true]);
  });

  it("N6: the label does not set the unit, only the text beside the first amount", () => {
    expect(differs("Annual limit: S$12,000 per year", "Annual limit: S$12,000 per month")).toEqual([true]);
    expect(differs("Annual limit: S$1,000,000 (room S$300 per day)", "Annual limit: S$1,000,000 per policy year")).toEqual([false]);
    expect(differs("Baggage: S$3,000 in total, S$500 per item", "Baggage: S$3,000 per trip")).toEqual([false]);
  });
});

describe("round 2: performance", () => {
  it("N12: 400k characters of one-line amounts are segmented in under 2 seconds", () => {
    const text = "S$1\n".repeat(100_000);
    const started = performance.now();
    segmentText(text);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
