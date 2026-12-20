import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

// Only runs with `npm run screenshots`: it rewrites docs/images.
test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to capture README screenshots");

const out = (name: string) => resolve(here, "..", "docs", "images", name);

async function nav(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();
}

test("capture README screenshots", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.addStyleTag({ content: ".toast{display:none!important}" });
  await expect(page.getByRole("heading", { name: "The vault is empty" })).toBeVisible();
  await page.screenshot({ path: out("01-empty-vault.png") });

  await page.getByRole("button", { name: "Load sample policies" }).click();
  await expect(page.getByTestId("policy-card")).toHaveCount(4);
  await page.screenshot({ path: out("02-vault.png") });

  await page.getByLabel("Search policies").fill("maternity");
  await page.screenshot({ path: out("03-vault-search.png") });
  await page.getByLabel("Search policies").fill("");

  await page.getByRole("button", { name: "Open Shield Plus Hospital Plan" }).click();
  await page.getByRole("button", { name: "Show source for Waiting period for maternity" }).click();
  await page.screenshot({ path: out("04-policy-review.png") });

  await nav(page, "Vault");
  await page.getByLabel("Compare Shield Plus Hospital Plan").check();
  await page.getByLabel("Compare CareEssential Health Plan").check();
  await nav(page, "Compare");
  await page.screenshot({ path: out("05-compare.png"), fullPage: true });

  await nav(page, "Checklist");
  for (const need of ["Pre-existing conditions", "Maternity and childbirth", "Dental", "Renewal terms"]) await page.getByLabel(need, { exact: true }).check();
  await page.screenshot({ path: out("06-checklist.png"), fullPage: true });

  await nav(page, "Add policy");
  await page.screenshot({ path: out("07-add.png") });

  await nav(page, "How it works");
  await page.screenshot({ path: out("08-rules.png") });
});
