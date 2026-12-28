import { evaluateChecklist, buildQuestions, NEED_BY_ID, STATUS_LABEL } from "./checklist";
import { comparePolicies } from "./compare";
import { formatDuration, formatIsoDate, formatMoney } from "./parse";
import type { Policy, PolicyField } from "./types";
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_SINGULAR, TYPE_LABEL } from "./types";
import { escapeHtml } from "./util";

export const DISCLAIMER =
  "PolicyLens reads policy text with keyword rules. It can miss or misread terms. It does not give insurance, medical or legal advice and it does not recommend any product. Check every figure against your policy document and ask your insurer to confirm.";

/** Neutralises spreadsheet formula injection: cells starting with = + - @ are prefixed with an apostrophe. */
export function csvCell(value: string | number | boolean | undefined): string {
  let text = value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const CSV_HEADER = [
  "policy_id",
  "policy_name",
  "insurer",
  "policy_type",
  "category",
  "label",
  "value",
  "amount",
  "currency",
  "waiting_days",
  "date_iso",
  "confidence",
  "edited_by_user",
  "rule_id",
  "source_line",
  "source_excerpt",
];

export function buildCsv(policies: Policy[]): string {
  const rows = [CSV_HEADER.map(csvCell).join(",")];
  for (const policy of policies) {
    for (const field of policy.fields) {
      rows.push(
        [
          policy.id,
          policy.name,
          policy.insurer,
          policy.type,
          field.category,
          field.label,
          field.value,
          field.amount,
          field.currency,
          field.days,
          field.isoDate,
          field.confidence,
          field.edited,
          field.ruleId,
          field.line || "",
          field.excerpt,
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return `${rows.join("\r\n")}\r\n`;
}

function fieldValueHtml(field: PolicyField): string {
  let text = field.value;
  if (field.category === "limit" && field.amount !== undefined && field.currency) text = `${formatMoney(field.amount, field.currency)} · ${field.value}`;
  else if (field.category === "waiting" && field.days !== undefined) text = `${formatDuration(field.days)} · ${field.value}`;
  else if (field.category === "renewal" && field.isoDate) text = `${formatIsoDate(field.isoDate)} · ${field.value}`;
  return escapeHtml(text);
}

function confidenceBadge(field: PolicyField): string {
  const label = field.confidence === "verified" ? "Verified by you" : field.confidence;
  return `<span class="badge ${field.confidence}">${escapeHtml(label)}</span>`;
}

const STYLE = `
:root{--navy:#0b1b33;--navy2:#13294b;--cream:#f7f0df;--paper:#fffaf0;--gold:#c9a24b;--ink:#1c2433;--muted:#5d6678}
*{box-sizing:border-box}
body{margin:0;background:var(--cream);color:var(--ink);font:15px/1.5 -apple-system,Segoe UI,Helvetica,Arial,sans-serif}
header.cover{background:var(--navy);color:var(--cream);padding:40px 48px;border-bottom:4px solid var(--gold)}
header.cover h1{margin:0;font:600 34px Georgia,'Iowan Old Style',serif;letter-spacing:.02em}
header.cover p{margin:6px 0 0;color:#d8c9a0}
main{max-width:1080px;margin:0 auto;padding:28px 24px 64px}
h2{font:600 24px Georgia,serif;color:var(--navy);border-bottom:2px solid var(--gold);padding-bottom:6px;margin:36px 0 14px}
h3{font:600 17px Georgia,serif;color:var(--navy2);margin:22px 0 8px}
.note{background:var(--paper);border:1px solid var(--gold);border-left:6px solid var(--gold);padding:12px 16px;border-radius:4px;color:var(--muted)}
.meta{display:flex;flex-wrap:wrap;gap:8px 24px;color:var(--muted);margin:0 0 6px}
table{width:100%;border-collapse:collapse;background:var(--paper);border:1px solid #e0d4b3;margin-bottom:10px}
th{background:var(--navy);color:var(--gold);text-align:left;padding:8px 10px;font-weight:600;font-size:13px}
td{padding:8px 10px;border-top:1px solid #eadfc2;vertical-align:top;font-size:14px}
td.src{color:var(--muted);font-size:12.5px;font-style:italic}
.badge{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;font-weight:600;text-transform:capitalize}
.badge.high{background:#dcebe1;color:#1f5a3a}.badge.medium{background:#f6e6bd;color:#6b4a07}
.badge.low{background:#f3d6d0;color:#8a2d1f}.badge.verified{background:var(--navy);color:var(--gold)}
.differs{background:#fbf2d4}.missing{color:#8a2d1f}
ol.q{padding-left:22px}ol.q li{margin:4px 0}
footer{margin-top:40px;color:var(--muted);font-size:12.5px}
@media print{header.cover{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`;

function policySection(policy: Policy): string {
  const parts = [`<h2>${escapeHtml(policy.name)}</h2>`];
  parts.push(
    `<p class="meta"><span>Type: ${TYPE_LABEL[policy.type]}</span><span>Insurer: ${escapeHtml(policy.insurer || "not detected")}</span>` +
      `<span>Policy no.: ${escapeHtml(policy.policyNumber || "not detected")}</span><span>Source: ${escapeHtml(policy.sourceName || "pasted text")}</span></p>`,
  );
  if (policy.notes) parts.push(`<p class="note">${escapeHtml(policy.notes)}</p>`);
  for (const category of CATEGORIES) {
    const fields = policy.fields.filter((field) => field.category === category);
    parts.push(`<h3>${CATEGORY_LABEL[category]} (${fields.length})</h3>`);
    if (fields.length === 0) {
      parts.push(`<p class="missing">No ${CATEGORY_SINGULAR[category].toLowerCase()} items extracted.</p>`);
      continue;
    }
    parts.push(
      `<table><thead><tr><th>Item</th><th>Value</th><th>Confidence</th><th>Source excerpt</th></tr></thead><tbody>` +
        fields
          .map(
            (field) =>
              `<tr><td>${escapeHtml(field.label)}</td><td>${fieldValueHtml(field)}</td><td>${confidenceBadge(field)}</td><td class="src">${
                field.excerpt ? `${field.line ? `Line ${field.line}: ` : ""}“${escapeHtml(field.excerpt)}”` : "Added by you"
              }</td></tr>`,
          )
          .join("") +
        `</tbody></table>`,
    );
  }
  return parts.join("\n");
}

function comparisonSection(policies: Policy[]): string {
  if (policies.length < 2) return "";
  const comparison = comparePolicies(policies);
  const head = `<tr><th>Item</th>${policies.map((policy) => `<th>${escapeHtml(policy.name)}</th>`).join("")}</tr>`;
  const sections = CATEGORIES.map((category) => {
    const rows = comparison.rows.filter((row) => row.category === category);
    if (rows.length === 0) return "";
    return (
      `<h3>${CATEGORY_LABEL[category]}</h3><table><thead>${head}</thead><tbody>` +
      rows
        .map(
          (row) =>
            `<tr class="${row.differs ? "differs" : ""}"><td>${escapeHtml(row.label)}</td>${row.cells
              .map((cell, index) =>
                cell
                  ? `<td>${escapeHtml(cell.display)}${row.largestIndex === index ? " <em>(largest figure listed)</em>" : ""}</td>`
                  : `<td class="missing">Not found</td>`,
              )
              .join("")}</tr>`,
        )
        .join("") +
      `</tbody></table>`
    );
  }).join("\n");
  return `<h2>Comparison</h2><p class="note">Highlighted rows differ between policies or are missing from at least one. “Not found” means the rules did not extract the item from the text, not that the policy lacks it.</p>${sections}`;
}

function checklistSection(policies: Policy[], needIds: string[]): string {
  const needs = needIds.filter((id) => NEED_BY_ID[id]);
  if (needs.length === 0 || policies.length === 0) return "";
  const results = evaluateChecklist(policies, needs);
  const matrix =
    `<table><thead><tr><th>Need you selected</th>${policies.map((policy) => `<th>${escapeHtml(policy.name)}</th>`).join("")}</tr></thead><tbody>` +
    results
      .map(
        (row) =>
          `<tr><td>${escapeHtml(row[0].need.label)}</td>${row
            .map((result) => `<td class="${result.status === "not-found" ? "missing" : ""}">${STATUS_LABEL[result.status]}</td>`)
            .join("")}</tr>`,
      )
      .join("") +
    `</tbody></table>`;
  const questions = buildQuestions(policies, needs);
  const lists = policies
    .map((policy) => {
      const own = questions.filter((question) => question.policyId === policy.id);
      return `<h3>${escapeHtml(policy.name)}</h3><ol class="q">${own
        .map((question) => `<li><strong>${escapeHtml(question.topic)}:</strong> ${escapeHtml(question.text)}</li>`)
        .join("")}</ol>`;
    })
    .join("");
  return `<h2>Coverage gap checklist</h2><p class="note">Based only on the needs you selected. It lists what the text does and does not mention and the questions to put to the insurer. It is not a recommendation.</p>${matrix}<h2>Questions for the insurer</h2>${lists}`;
}

export interface ReportOptions {
  policies: Policy[];
  needIds: string[];
  now?: Date;
}

/** A single self-contained HTML file: no scripts, no external requests. */
export function buildHtmlReport({ policies, needIds, now = new Date() }: ReportOptions): string {
  const generated = now.toISOString().slice(0, 10);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>PolicyLens report ${generated}</title><style>${STYLE}</style></head>
<body>
<header class="cover"><h1>PolicyLens report</h1><p>${policies.length} polic${policies.length === 1 ? "y" : "ies"} · generated ${generated} · created locally in your browser</p></header>
<main>
<p class="note">${escapeHtml(DISCLAIMER)}</p>
${policies.map(policySection).join("\n")}
${comparisonSection(policies)}
${checklistSection(policies, needIds)}
<footer>Generated by PolicyLens. This file contains no scripts and makes no network requests.</footer>
</main></body></html>
`;
}
