import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildCsv, buildHtmlReport, csvCell } from "../src/lib/exporters";
import { extractPolicy } from "../src/lib/extract";
import { SAMPLES, sampleText } from "../src/lib/samples";
import { STORAGE_KEY, buildJsonExport, loadVault, parseJsonImport, saveVault } from "../src/lib/storage";
import { RAW_TEXT_MAX } from "../src/lib/types";
import type { KeyValueStore } from "../src/lib/storage";

const NOW = new Date("2026-12-20T10:00:00");
const policies = SAMPLES.slice(0, 2).map((definition) => extractPolicy(sampleText(definition, NOW), { sourceName: definition.id, sourceKind: "sample", now: NOW }));

function fakeStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

describe("storage", () => {
  it("round-trips the vault through the store", () => {
    const store = fakeStore();
    expect(saveVault(store, { policies, selectedNeeds: ["baggage"], compareIds: [policies[0].id] })).toBeNull();
    const loaded = loadVault(store);
    expect(loaded.policies).toHaveLength(2);
    expect(loaded.policies[0].fields.length).toBe(policies[0].fields.length);
    expect(loaded.selectedNeeds).toEqual(["baggage"]);
    expect(loaded.compareIds).toEqual([policies[0].id]);
  });

  it("recovers from corrupt data and drops malformed policies", () => {
    expect(loadVault(fakeStore({ [STORAGE_KEY]: "{not json" })).policies).toEqual([]);
    const mixed = JSON.stringify({ policies: [null, 7, { name: "Kept", type: "bogus", fields: [{ category: "nope" }, { category: "limit", label: "A", value: "S$1" }] }] });
    const loaded = loadVault(fakeStore({ [STORAGE_KEY]: mixed }));
    expect(loaded.policies).toHaveLength(1);
    expect(loaded.policies[0].type).toBe("other");
    expect(loaded.policies[0].fields).toHaveLength(1);
  });

  it("reports a failed write instead of throwing", () => {
    const full: KeyValueStore = {
      getItem: () => null,
      removeItem: () => undefined,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(saveVault(full, { policies: [], selectedNeeds: [], compareIds: [] })).toMatch(/could not save/i);
  });

  it("imports a JSON export with fresh ids and rejects other files", () => {
    const { policies: imported, error } = parseJsonImport(buildJsonExport(policies, NOW));
    expect(error).toBeNull();
    expect(imported).toHaveLength(2);
    expect(imported[0].id).not.toBe(policies[0].id);
    expect(parseJsonImport("[]").error).toMatch(/no policies/i);
    expect(parseJsonImport("nope").error).toMatch(/not valid json/i);
  });
});

describe("import validation", () => {
  const wrap = (policy: unknown, extra: Record<string, unknown> = {}) => JSON.stringify({ app: "PolicyLens", version: 1, policies: [policy], ...extra });

  it("F15: drops an isoDate that is not a real calendar date", () => {
    const field = { category: "renewal", label: "Renewal date", value: "x" };
    const { policies: imported } = parseJsonImport(wrap({ name: "A", fields: [{ ...field, isoDate: "2027-13-45" }, { ...field, isoDate: "2027-02-29" }, { ...field, isoDate: "2027-02-28" }] }));
    expect(imported[0].fields.map((f) => f.isoDate)).toEqual([undefined, undefined, "2027-02-28"]);
  });

  it("F15: gives duplicate field ids new ids so edit and delete hit one field", () => {
    const { policies: imported } = parseJsonImport(
      wrap({ name: "A", fields: [{ id: "f", category: "limit", label: "a", value: "S$1" }, { id: "f", category: "limit", label: "b", value: "S$2" }] }),
    );
    const ids = imported[0].fields.map((f) => f.id);
    expect(ids[0]).toBe("f");
    expect(new Set(ids).size).toBe(2);
  });

  it("F15: replaces an unparseable createdAt and normalises a valid one", () => {
    const junk = parseJsonImport(wrap({ name: "A", createdAt: "<script>", updatedAt: 5, fields: [] })).policies[0];
    expect(Number.isNaN(Date.parse(junk.createdAt))).toBe(false);
    expect(Number.isNaN(Date.parse(junk.updatedAt))).toBe(false);
    expect(junk.createdAt).not.toContain("<");
    const good = parseJsonImport(wrap({ name: "A", createdAt: "2026-03-01T10:00:00Z", fields: [] })).policies[0];
    expect(good.createdAt).toBe("2026-03-01T10:00:00.000Z");
  });

  it("F15: refuses a backup from a newer version with a clear message", () => {
    const result = parseJsonImport(wrap({ name: "A", fields: [] }, { version: 99 }));
    expect(result.policies).toHaveLength(0);
    expect(result.error).toMatch(/newer version of PolicyLens/);
    expect(result.error).toContain("99");
  });

  it("F15: tells the user when long source text was cut", () => {
    const result = parseJsonImport(wrap({ name: "A", rawText: "x".repeat(RAW_TEXT_MAX + 5), fields: [] }));
    expect(result.error).toBeNull();
    expect(result.policies[0].rawText).toHaveLength(RAW_TEXT_MAX);
    expect(result.notice).toMatch(/200,000 characters/);
    expect(parseJsonImport(wrap({ name: "A", rawText: "short", fields: [] })).notice).toBeUndefined();
  });
});

describe("content security policy", () => {
  const strict = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "base-uri 'none'",
    "form-action 'none'",
  ];

  it("F14: index.html carries the audited policy as a meta tag, without frame-ancestors", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html);
    expect(meta).not.toBeNull();
    expect(meta![1].split(/;\s*/)).toEqual(strict);
    expect(meta![1]).not.toContain("frame-ancestors");
  });

  it("F14: the generated report blocks scripts and requests itself", () => {
    const html = buildHtmlReport({ policies, needIds: [], now: NOW });
    expect(html).toContain(`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`);
  });
});

describe("exporters", () => {
  it("neutralises spreadsheet formulas and escapes quotes in CSV", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell("-5")).toBe('"-5"');
    expect(csvCell(undefined)).toBe('""');
  });

  it("writes one CSV row per field with source and confidence", () => {
    const csv = buildCsv(policies);
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(1 + policies[0].fields.length + policies[1].fields.length);
    expect(lines[0]).toContain('"source_excerpt"');
    expect(csv).toContain('"limit.labelled"');
  });

  it("builds a self-contained HTML report that escapes content", () => {
    const hostile = structuredClone(policies[0]);
    hostile.name = "<script>alert(1)</script>";
    hostile.fields[0].excerpt = "<img src=x onerror=alert(1)>";
    const html = buildHtmlReport({ policies: [hostile, policies[1]], needIds: ["pre-existing", "baggage"], now: NOW });
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script");
    expect(html).not.toMatch(/<img src=x/);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).toContain("Comparison");
    expect(html).toContain("Questions for the insurer");
    expect(html).toContain("does not give insurance, medical or legal advice");
  });
});
