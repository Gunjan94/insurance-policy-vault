import { describe, expect, it } from "vitest";
import { buildQuestions, evaluateNeed, NEED_BY_ID } from "../src/lib/checklist";
import { canonicalKey } from "../src/lib/canonical";
import { comparePolicies } from "../src/lib/compare";
import { extractPolicy } from "../src/lib/extract";
import { SAMPLES, sampleText } from "../src/lib/samples";
import { DEFAULT_FILTERS, filterPolicies, nextDate, searchPolicies } from "../src/lib/vault";

const NOW = new Date("2026-12-20T10:00:00");
const policies = SAMPLES.map((definition) => extractPolicy(sampleText(definition, NOW), { sourceName: definition.id, sourceKind: "sample", now: NOW }));
const [healthA, healthB, life, travel] = policies;

describe("comparePolicies", () => {
  it("lines up equivalent limits across policies and marks the largest figure", () => {
    const { rows } = comparePolicies([healthA, healthB]);
    const annual = rows.find((row) => row.category === "limit" && row.key === "annual-limit");
    expect(annual).toBeDefined();
    expect(annual!.cells.every(Boolean)).toBe(true);
    expect(annual!.cells.map((cell) => cell!.amount)).toEqual([1_000_000, 600_000]);
    expect(annual!.differs).toBe(true);
    expect(annual!.largestIndex).toBe(0);
  });

  it("aligns waiting periods by topic and compares them in days", () => {
    const { rows } = comparePolicies([healthA, healthB]);
    const preExisting = rows.find((row) => row.category === "waiting" && row.key === "pre-existing");
    expect(preExisting!.cells.map((cell) => cell!.days)).toEqual([720, 360]);
  });

  it("matches similar exclusions and reports ones found in only one policy", () => {
    const { rows } = comparePolicies([healthA, healthB]);
    const exclusions = rows.filter((row) => row.category === "exclusion");
    const cosmetic = exclusions.find((row) => /cosmetic/i.test(row.label));
    expect(cosmetic!.cells.every(Boolean)).toBe(true);
    expect(cosmetic!.differs).toBe(false);
    const fertility = exclusions.find((row) => /fertility/i.test(row.label));
    expect(fertility!.cells).toEqual([expect.anything(), null]);
    expect(fertility!.differs).toBe(true);
  });

  it("never picks a largest figure across different currencies", () => {
    const usd = structuredClone(healthB);
    usd.fields.forEach((field) => {
      if (field.currency) field.currency = "USD";
    });
    const row = comparePolicies([healthA, usd]).rows.find((item) => item.key === "annual-limit");
    expect(row!.largestIndex).toBeNull();
  });

  it("does not read “accidental” as dental", () => {
    expect(canonicalKey("Waiting period for accidental injury", "waiting").key).not.toBe("dental");
    const accidental = extractPolicy("No waiting period applies to accidental injury.", { sourceName: "x.txt", sourceKind: "paste", now: NOW });
    expect(evaluateNeed(NEED_BY_ID["dental"], accidental).status).toBe("not-found");
  });

  it("maps free-text labels onto canonical keys", () => {
    expect(canonicalKey("Hospital room and board", "limit").key).toBe("room-board");
    expect(canonicalKey("Something unusual", "limit").key).toBe("limit:something unusual");
  });
});

describe("coverage gap checklist", () => {
  it("reports where a selected need appears in extracted terms", () => {
    const result = evaluateNeed(NEED_BY_ID["pre-existing"], healthA);
    expect(result.status).toBe("extracted");
    expect(result.waiting.length).toBeGreaterThan(0);
    expect(result.exclusions.length).toBeGreaterThan(0);
  });

  it("separates not found from mentioned in text only", () => {
    expect(evaluateNeed(NEED_BY_ID["baggage"], healthA).status).toBe("not-found");
    const textOnly = structuredClone(life);
    textOnly.fields = [];
    textOnly.rawText += "\nBeneficiaries may be changed by written notice.";
    expect(evaluateNeed(NEED_BY_ID["beneficiary"], textOnly).status).toBe("text-only");
  });

  it("phrases insurer questions neutrally and only for selected needs", () => {
    const questions = buildQuestions([travel], ["baggage", "dental"]);
    const text = questions.map((question) => question.text).join("\n");
    expect(text).toMatch(/baggage/i);
    expect(text).toMatch(/Does this policy cover dental/i);
    expect(text).not.toMatch(/should (buy|choose)|recommend/i);
    expect(questions.filter((question) => question.needId === "maternity")).toHaveLength(0);
  });
});

describe("vault search and filters", () => {
  it("requires every search word and returns matching fields", () => {
    const hits = searchPolicies(policies, "maternity 12 months");
    expect(hits.map((hit) => hit.policy.name)).toContain("Shield Plus Hospital Plan");
    expect(searchPolicies(policies, "zzzz")).toHaveLength(0);
  });

  it("filters by type and by dates within 90 days", () => {
    const today = "2026-12-20";
    expect(filterPolicies(policies, { ...DEFAULT_FILTERS, type: "travel" }, today)).toHaveLength(1);
    const soon = filterPolicies(policies, { ...DEFAULT_FILTERS, renewingSoon: true }, today).map((hit) => hit.policy.name);
    expect(soon).toContain("Nomad Voyager Single Trip");
    expect(nextDate(travel, today)?.days).toBe(24);
  });
});
