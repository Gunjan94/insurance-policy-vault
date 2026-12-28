import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

const fixture = (name: string) => resolve(here, "fixtures", name);

async function nav(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();
}

async function loadSamples(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Load sample policies" }).click();
  await expect(page.getByTestId("policy-card")).toHaveCount(4);
}

const cspViolations: string[] = [];

test.beforeEach(async ({ page }) => {
  cspViolations.length = 0;
  page.on("pageerror", (error) => {
    throw error;
  });
  // The page ships a meta Content-Security-Policy: PDF.js, Mammoth and the exports must all work under it.
  page.on("console", (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) cspViolations.push(message.text());
  });
});

test.afterEach(() => {
  expect(cspViolations).toEqual([]);
});

test("ingests PDF, DOCX and TXT policies and extracts terms from each", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The vault is empty" })).toBeVisible();
  await nav(page, "Add policy");

  await page.getByTestId("file-input").setInputFiles([fixture("travel-policy.pdf"), fixture("health-policy.docx"), fixture("life-policy.txt")]);
  const results = page.locator(".result.ok");
  await expect(results).toHaveCount(3);
  await expect(results.filter({ hasText: "travel-policy.pdf" })).toContainText("items extracted");
  await expect(page.locator(".result.error")).toHaveCount(0);

  await nav(page, "Vault");
  await expect(page.getByTestId("policy-card")).toHaveCount(3);

  // PDF (travel): limits and an exclusion bullet.
  await page.getByLabel("Search policies").fill("bungee");
  await expect(page.getByTestId("policy-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Open Annual Travel Shield" }).click();
  await expect(page.getByLabel("Emergency medical expenses overseas value")).toHaveValue("up to S$300,000 per insured person");
  await expect(page.getByTestId("source-text")).toContainText("Aerolink General Insurance Ltd");
  await expect(page.getByLabel("Policy name", { exact: true })).toHaveValue("Annual Travel Shield");

  // DOCX (health): waiting period converted to months.
  await nav(page, "Vault");
  await page.getByLabel("Search policies").fill("36 months");
  await page.getByRole("button", { name: "Open Basic Hospital Cover" }).click();
  await expect(page.getByLabel("Waiting period for pre-existing conditions value")).toHaveValue("36 months");
  await expect(page.locator(".readout", { hasText: "Read as 36 months" }).first()).toBeVisible();
  await expect(page.getByText("Renewal date").first()).toBeVisible();

  // TXT (life): ambiguous numeric dates are flagged for review.
  await nav(page, "Vault");
  await page.getByLabel("Search policies").fill("critical illness");
  await page.getByRole("button", { name: "Open Term Life 10" }).click();
  await expect(page.getByLabel("Death benefit value")).toHaveValue(/S\$300,000/);
  await expect(page.locator(".badge-medium").first()).toBeVisible();
});

test("reads a PDF benefit table where each row is a label and a value", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Add policy");
  await page.getByTestId("file-input").setInputFiles(fixture("table-policy.pdf"));
  await expect(page.locator(".result.ok")).toContainText("7 items extracted");
  await nav(page, "Vault");
  await page.getByRole("button", { name: /^Open / }).click();
  await expect(page.getByLabel("Baggage value")).toHaveValue("S$3,000");
  await expect(page.getByLabel("Maternity waiting period value")).toHaveValue("10 months");
  await expect(page.getByLabel("Renewal date value")).toHaveValue("1 Mar 2027");
});

test("pasted text is extracted and unsupported files are rejected with a message", async ({ page }) => {
  await page.goto("/");
  await nav(page, "Add policy");
  await page.getByLabel("Policy text").fill("Hospital room and board: up to S$400 per day\nWaiting period for maternity: 9 months\nRenewal date: 1 June 2027\nThe following are not covered:\n- Fertility treatment");
  await page.getByLabel("Policy name (optional)").fill("Employer plan");
  await page.getByRole("button", { name: "Extract terms" }).click();
  await expect(page.locator(".result.ok")).toContainText("4 items extracted");

  await page.getByTestId("file-input").setInputFiles({ name: "scan.png", mimeType: "image/png", buffer: Buffer.from("not a policy") });
  await expect(page.locator(".result.error")).toContainText("choose a PDF, DOCX, TXT or Markdown file");
  await nav(page, "Vault");
  await expect(page.getByTestId("policy-card")).toHaveCount(1);
});

test("edits an extracted field, saves it, and keeps it after reload", async ({ page }) => {
  await loadSamples(page);
  await page.getByRole("button", { name: "Open Shield Plus Hospital Plan" }).click();

  const value = page.getByLabel("Annual limit value");
  await expect(value).toHaveValue("S$1,000,000 per policy year");
  await expect(page.getByText("All changes saved")).toBeVisible();

  await value.fill("S$750,000 per policy year");
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  const row = page.getByTestId("field-row").filter({ has: page.getByLabel("Annual limit value") });
  await expect(row).toContainText("Read as SGD 750,000");
  await expect(row.locator(".badge-verified")).toBeVisible();

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("All changes saved")).toBeVisible();

  // Source excerpt is highlighted in the source panel.
  await page.getByRole("button", { name: "Show source for Annual limit" }).click();
  await expect(page.locator(".source-panel mark")).toContainText("Annual limit: S$1,000,000 per policy year");

  await page.reload();
  await page.getByRole("button", { name: "Open Shield Plus Hospital Plan" }).click();
  await expect(page.getByLabel("Annual limit value")).toHaveValue("S$750,000 per policy year");
  await expect(page.getByTestId("field-row").filter({ has: page.getByLabel("Annual limit value") }).locator(".badge-verified")).toBeVisible();

  // Discarding restores the saved value.
  await page.getByLabel("Annual limit value").fill("S$1");
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.getByLabel("Annual limit value")).toHaveValue("S$750,000 per policy year");
});

test("compares policies and exports HTML, CSV and JSON", async ({ page }) => {
  await loadSamples(page);
  await page.getByLabel("Compare Shield Plus Hospital Plan").check();
  await page.getByLabel("Compare CareEssential Health Plan").check();
  await nav(page, "Compare");

  const table = page.getByTestId("compare-table");
  const annual = table.getByRole("row", { name: /Annual limit/ }).first();
  await expect(annual).toContainText("SGD 1,000,000");
  await expect(annual).toContainText("SGD 600,000");
  await expect(annual).toContainText("Largest figure listed");
  const preExisting = table.locator("tr", { has: page.getByRole("cell", { name: "Pre-existing conditions", exact: true }) });
  await expect(preExisting).toContainText("24 months");
  await expect(preExisting).toContainText("12 months");
  await expect(table.getByText("Not found").first()).toBeVisible();

  const allRows = await table.locator("tbody tr").count();
  await page.getByLabel("Show only rows that differ").check();
  expect(await table.locator("tbody tr").count()).toBeLessThan(allRows);

  // Pick a need so the report includes the checklist.
  await nav(page, "Checklist");
  await page.getByLabel("Pre-existing conditions").check();
  await nav(page, "Export");

  const html = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download HTML report" }).click();
  const htmlDownload = await html;
  expect(htmlDownload.suggestedFilename()).toMatch(/^policylens-report-\d{4}-\d{2}-\d{2}\.html$/);
  const htmlText = readFileSync((await htmlDownload.path())!, "utf8");
  expect(htmlText).toContain("Shield Plus Hospital Plan");
  expect(htmlText).toContain("Coverage gap checklist");
  expect(htmlText).not.toContain("<script");

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const csvText = readFileSync((await (await csv).path())!, "utf8");
  expect(csvText.split("\r\n")[0]).toContain('"policy_name"');
  expect(csvText).toContain("Annual limit");

  const json = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON" }).click();
  const parsed = JSON.parse(readFileSync((await (await json).path())!, "utf8"));
  expect(parsed.app).toBe("PolicyLens");
  expect(parsed.policies).toHaveLength(4);
  expect(parsed.policies[0].fields.length).toBeGreaterThan(5);

  // Round-trip: erase, then import the backup.
  await page.getByRole("button", { name: "Erase vault…" }).click();
  await page.getByRole("button", { name: "Yes, erase everything" }).click();
  await nav(page, "Vault");
  await expect(page.getByRole("heading", { name: "The vault is empty" })).toBeVisible();
  await nav(page, "Export");
  await page.getByLabel("Import JSON backup").setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(parsed)) });
  await nav(page, "Vault");
  await expect(page.getByTestId("policy-card")).toHaveCount(4);
});

test("checklist reports selected needs and drafts neutral questions", async ({ page }) => {
  await loadSamples(page);
  await nav(page, "Checklist");
  await page.getByLabel("Pre-existing conditions").check();
  await page.getByLabel("Baggage and belongings").check();
  await page.getByLabel("Dental", { exact: true }).check();

  const table = page.getByTestId("checklist-table");
  await expect(table.getByRole("row", { name: /Baggage and belongings/ })).toContainText("Found in extracted terms");
  await expect(table.getByRole("row", { name: /Baggage and belongings/ })).toContainText("Not found in text");
  const questions = page.getByTestId("questions");
  await expect(questions).toContainText("Does this policy cover baggage and belongings?");
  await expect(questions).not.toContainText(/we recommend|you should buy/i);

  // The selection survives a reload.
  await page.reload();
  await nav(page, "Checklist");
  await expect(page.getByLabel("Baggage and belongings")).toBeChecked();
});

test("the How it works page fits a 375px phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await nav(page, "How it works");
  await expect(page.getByRole("heading", { name: "How extraction works" })).toBeVisible();
  const widths = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, window: window.innerWidth }));
  expect(widths.page).toBeLessThanOrEqual(widths.window);
});
