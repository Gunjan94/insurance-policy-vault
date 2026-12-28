import { describe, expect, it } from "vitest";
import { addDaysIso, daysBetween, formatDuration, formatIsoDate, formatMoney, isRealIsoDate, parseAmounts, parseDates, parseDuration, wholeMonths } from "../src/lib/parse";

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

describe("parseAmounts: digit grouping", () => {
  it("F2: reads Indian lakh and crore grouping", () => {
    expect(parseAmounts("Rs. 5,00,000")[0]).toMatchObject({ amount: 500_000, currency: "INR", ambiguous: false });
    expect(parseAmounts("INR 5,00,000 per year")[0]).toMatchObject({ amount: 500_000, currency: "INR" });
    expect(parseAmounts("Rs. 1,00,00,000")[0].amount).toBe(10_000_000);
    expect(parseAmounts("S$1,000,000.50")[0].amount).toBe(1_000_000.5);
  });

  it("F2: reads dot-grouped and European decimal amounts only when they are unambiguous", () => {
    expect(parseAmounts("EUR 30.000,00")[0]).toMatchObject({ amount: 30_000, currency: "EUR", ambiguous: false });
    expect(parseAmounts("S$1.000.000")[0]).toMatchObject({ amount: 1_000_000, ambiguous: false });
    expect(parseAmounts("S$1.5 million")[0]).toMatchObject({ amount: 1_500_000, ambiguous: false });
  });

  it("F2: flags space-grouped, single-dot and comma-decimal amounts as ambiguous", () => {
    for (const text of ["S$100 000", "S$1.000", "S$30,00", "EUR 1.000", "100 000 SGD", "S$100,0000"]) {
      const [money] = parseAmounts(text);
      expect(money?.ambiguous, text).toBe(true);
    }
  });

  it("F10: reads 'S $', 'SGD$' and a symbol followed by a line break", () => {
    expect(parseAmounts("S $100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
    expect(parseAmounts("SGD$100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
    expect(parseAmounts("S$\n100,000")[0]).toMatchObject({ amount: 100_000, currency: "SGD" });
  });
});

describe("parseDuration", () => {
  it("F13: accepts yr, yrs, mth, mths, wk and decimal counts", () => {
    expect(parseDuration("1 yr")?.days).toBe(365);
    expect(parseDuration("2 yrs")?.days).toBe(730);
    expect(parseDuration("3 mths")?.days).toBe(90);
    expect(parseDuration("1 mth")?.days).toBe(30);
    expect(parseDuration("2 wks")?.days).toBe(14);
    expect(parseDuration("1.5 years")?.days).toBe(540);
    expect(parseDuration("12 consecutive months")?.days).toBe(360);
  });

  it("F13: compares month and year based durations in whole months", () => {
    expect(wholeMonths(360)).toBe(12);
    expect(wholeMonths(365)).toBe(12);
    expect(wholeMonths(730)).toBe(24);
    expect(wholeMonths(90)).toBe(3);
    expect(wholeMonths(45)).toBeUndefined();
  });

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

describe("isRealIsoDate", () => {
  it("F15: accepts real calendar dates only", () => {
    expect(isRealIsoDate("2027-02-28")).toBe(true);
    expect(isRealIsoDate("2028-02-29")).toBe(true);
    for (const bad of ["2027-13-45", "2027-02-29", "9999-99-99", "2027-1-1", "", "tomorrow"]) expect(isRealIsoDate(bad), bad).toBe(false);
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
