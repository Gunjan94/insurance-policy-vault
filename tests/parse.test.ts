import { describe, expect, it } from "vitest";
import { addDaysIso, daysBetween, formatDuration, formatIsoDate, formatMoney, parseAmounts, parseDates, parseDuration } from "../src/lib/parse";

describe("parseAmounts", () => {
  it("reads prefixed currency symbols and codes", () => {
    const [a, b, c] = parseAmounts("Limit S$1,000,000, then USD 2,500 and £300");
    expect(a).toMatchObject({ amount: 1_000_000, currency: "SGD" });
    expect(b).toMatchObject({ amount: 2_500, currency: "USD" });
    expect(c).toMatchObject({ amount: 300, currency: "GBP" });
  });

  it("handles multipliers and trailing currency codes", () => {
    expect(parseAmounts("up to S$1.5 million")[0].amount).toBe(1_500_000);
    expect(parseAmounts("cover of $5k")[0]).toMatchObject({ amount: 5_000, currency: "$" });
    expect(parseAmounts("benefit of 40,000 SGD")[0]).toMatchObject({ amount: 40_000, currency: "SGD" });
  });

  it("does not mistake words starting with m for a multiplier", () => {
    expect(parseAmounts("S$500 maximum per month")[0].amount).toBe(500);
  });
});

describe("parseDuration", () => {
  it("converts units to days", () => {
    expect(parseDuration("a waiting period of 30 days")?.days).toBe(30);
    expect(parseDuration("12 months")?.days).toBe(360);
    expect(parseDuration("2-year exclusion")?.days).toBe(730);
    expect(parseDuration("six weeks")?.days).toBe(42);
  });

  it("accepts words with a bracketed figure and ignores money", () => {
    expect(parseDuration("thirty (30) days")?.days).toBe(30);
    expect(parseDuration("S$100 per year")).toBeNull();
  });

  it("formats days back into the largest clean unit", () => {
    expect(formatDuration(360)).toBe("12 months");
    expect(formatDuration(730)).toBe("2 years");
    expect(formatDuration(14)).toBe("2 weeks");
    expect(formatDuration(0)).toBe("None");
  });
});

describe("parseDates", () => {
  it("reads ISO, long-form and numeric dates", () => {
    const dates = parseDates("From 2026-03-01, 5 April 2026, Jun 9, 2026 and 31/12/2026.");
    expect(dates.map((d) => d.iso)).toEqual(["2026-03-01", "2026-04-05", "2026-06-09", "2026-12-31"]);
  });

  it("reads numeric dates day-first and flags ambiguity", () => {
    const [ambiguous] = parseDates("renews on 03/04/2026");
    expect(ambiguous.iso).toBe("2026-04-03");
    expect(ambiguous.ambiguous).toBe(true);
    const [clear] = parseDates("renews on 25/04/2026");
    expect(clear.ambiguous).toBe(false);
  });

  it("rejects impossible dates", () => {
    expect(parseDates("on 31 February 2026")).toHaveLength(0);
  });

  it("does date arithmetic and formatting without time-zone drift", () => {
    expect(addDaysIso("2026-12-20", 45)).toBe("2027-02-03");
    expect(daysBetween("2026-12-20", "2027-01-01")).toBe(12);
    expect(formatIsoDate("2027-02-03")).toBe("3 Feb 2027");
    expect(formatMoney(1500, "SGD")).toBe("SGD 1,500");
  });
});
