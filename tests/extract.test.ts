import { describe, expect, it } from "vitest";
import { applyFieldEdit } from "../src/lib/edit";
import { detectPolicyType, extractFields, extractPolicy, segmentText } from "../src/lib/extract";
import { SAMPLES, renderDates, sampleText } from "../src/lib/samples";
import type { PolicyField } from "../src/lib/types";

const NOW = new Date("2026-12-20T10:00:00");

function sample(id: string) {
  const definition = SAMPLES.find((item) => item.id === id)!;
  return extractPolicy(sampleText(definition, NOW), { sourceName: `${id}.txt`, sourceKind: "sample", now: NOW });
}

const find = (fields: PolicyField[], category: PolicyField["category"], pattern: RegExp) =>
  fields.find((field) => field.category === category && pattern.test(field.label));

describe("limit rules", () => {
  it("extracts a labelled amount with high confidence and a source excerpt", () => {
    const [field] = extractFields("Annual limit: S$1,000,000 per policy year");
    expect(field).toMatchObject({ category: "limit", label: "Annual limit", amount: 1_000_000, currency: "SGD", confidence: "high", ruleId: "limit.labelled" });
    expect(field.excerpt).toContain("Annual limit");
    expect(field.line).toBe(1);
  });

  it("scores sentence-style amounts lower and labels them by topic", () => {
    const fields = extractFields("The insurer will pay S$5,000 for dental treatment.");
    expect(fields[0]).toMatchObject({ category: "limit", amount: 5_000, confidence: "low" });
    expect(fields[0].label.toLowerCase()).toContain("dental");
  });

  it("ignores premium amounts and bare numbers", () => {
    expect(extractFields("Premium: S$85 per month")).toHaveLength(0);
    expect(extractFields("Reference number 12345 is on your schedule")).toHaveLength(0);
  });
});

describe("exclusion rules", () => {
  it("reads bullets under an exclusions heading and stops at the next section", () => {
    const text = "Exclusions\n- Cosmetic surgery\n- War or terrorism\n\nPolicy dates\nRenewal date: 1 January 2027";
    const fields = extractFields(text);
    const exclusions = fields.filter((field) => field.category === "exclusion");
    expect(exclusions.map((field) => field.value)).toEqual(["Cosmetic surgery", "War or terrorism"]);
    expect(exclusions.every((field) => field.confidence === "high")).toBe(true);
    expect(fields.some((field) => field.category === "renewal" && field.isoDate === "2027-01-01")).toBe(true);
  });

  it("finds an exclusions list in text with no blank lines, as PDF extraction produces", () => {
    const text = "Benefits\nTrip cancellation: up to S$5,000 per trip\nNot covered\n- Travel against medical advice\n- War\nPolicy dates\nRenewal date: 1 January 2027";
    const fields = extractFields(text);
    expect(fields.filter((field) => field.category === "exclusion").map((field) => field.value)).toEqual(["Travel against medical advice", "War"]);
    expect(fields.find((field) => field.category === "renewal")?.isoDate).toBe("2027-01-01");
  });

  it("finds exclusion wording in ordinary sentences with medium confidence", () => {
    const [field] = extractFields("Claims arising from war are excluded.");
    expect(field).toMatchObject({ category: "exclusion", confidence: "medium", ruleId: "exclusion.sentence" });
  });
});

describe("waiting period rules", () => {
  it("normalises durations to days", () => {
    const field = find(extractFields("Waiting period for maternity: 12 months"), "waiting", /maternity/);
    expect(field).toMatchObject({ days: 360, confidence: "high", ruleId: "waiting.keyword" });
  });

  it("records an explicit absence of a waiting period as zero days", () => {
    const [field] = extractFields("No waiting period applies to accidental injury.");
    expect(field).toMatchObject({ category: "waiting", days: 0 });
  });

  it("does not treat a grace period as a waiting period", () => {
    const fields = extractFields("Grace period: 30 days after the premium due date.");
    expect(fields.map((field) => field.category)).toEqual(["renewal"]);
  });
});

describe("renewal rules", () => {
  it("labels start and end dates of a policy period", () => {
    const fields = extractFields("Policy period: 1 March 2026 to 28 February 2027");
    expect(fields.map((field) => [field.label, field.isoDate])).toEqual([
      ["Policy start date", "2026-03-01"],
      ["Policy end date", "2027-02-28"],
    ]);
  });

  it("marks ambiguous numeric dates as medium confidence", () => {
    const [field] = extractFields("Renewal date: 03/04/2027");
    expect(field).toMatchObject({ isoDate: "2027-04-03", confidence: "medium" });
  });

  it("ignores dates with no renewal cue", () => {
    expect(extractFields("The brochure was printed on 2 May 2025.")).toHaveLength(0);
  });
});

describe("document handling", () => {
  it("joins wrapped lines so sentences are not split", () => {
    const segments = segmentText("Surgery: up to S$25,000\nper surgical procedure in a year");
    expect(segments).toHaveLength(1);
    expect(segments[0].text).toContain("per surgical procedure");
  });

  it("detects policy type from vocabulary and falls back to other", () => {
    expect(detectPolicyType("trip cancellation, baggage loss and flight delay for your travel")).toBe("travel");
    expect(detectPolicyType("Death benefit and sum assured paid to the beneficiary. Terminal illness cover.")).toBe("life");
    expect(detectPolicyType("A brochure with no insurance words")).toBe("other");
  });

  it("extracts all four categories from every sample policy", () => {
    for (const definition of SAMPLES) {
      const policy = sample(definition.id);
      const categories = new Set(policy.fields.map((field) => field.category));
      expect(categories, definition.id).toEqual(new Set(["limit", "exclusion", "waiting", "renewal"]));
      expect(policy.insurer, definition.id).not.toBe("");
      expect(policy.policyNumber, definition.id).not.toBe("");
    }
    expect(sample("sample-health-a").type).toBe("health");
    expect(sample("sample-life").type).toBe("life");
    expect(sample("sample-travel").type).toBe("travel");
  });

  it("makes sample dates relative to today", () => {
    expect(renderDates("Renewal date: {{iso:45}}", NOW)).toBe("Renewal date: 2027-02-03");
    expect(renderDates("{{-1}}", NOW)).toBe("19 December 2026");
  });
});

describe("editing", () => {
  it("re-derives the numeric value and marks the field verified", () => {
    const [field] = extractFields("Annual limit: S$1,000,000 per policy year");
    const edited = applyFieldEdit(field, { value: "S$750,000 per policy year" });
    expect(edited).toMatchObject({ amount: 750_000, confidence: "verified", edited: true });
    const moved = applyFieldEdit(edited, { category: "waiting", value: "6 months" });
    expect(moved).toMatchObject({ days: 180, amount: undefined });
  });
});
