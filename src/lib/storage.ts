import type { Category, Confidence, Policy, PolicyField, PolicyType, SourceKind, VaultState } from "./types";
import { isRealIsoDate } from "./parse";
import { CATEGORIES, POLICY_TYPES, RAW_TEXT_MAX } from "./types";
import { newId } from "./util";

export const STORAGE_KEY = "policylens.vault.v1";
export const EXPORT_VERSION = 1;

/** The subset of the Web Storage API the app needs, so tests can pass a fake. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const CONFIDENCES: Confidence[] = ["high", "medium", "low", "verified"];
const SOURCE_KINDS: SourceKind[] = ["pdf", "docx", "txt", "paste", "sample", "import"];

function asString(value: unknown, fallback = "", max = 200_000): string {
  return typeof value === "string" ? value.slice(0, max) : fallback;
}

/** Keeps a valid timestamp (as ISO text) and replaces anything else with the fallback. */
function asTimestamp(value: unknown, fallback: string): string {
  const time = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time) ? fallback : new Date(time).toISOString();
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitiseField(input: unknown): PolicyField | null {
  if (!isRecord(input)) return null;
  const category = input.category as Category;
  if (!CATEGORIES.includes(category)) return null;
  const confidence = CONFIDENCES.includes(input.confidence as Confidence) ? (input.confidence as Confidence) : "low";
  const isoDate = asString(input.isoDate);
  return {
    id: asString(input.id) || newId(),
    category,
    label: asString(input.label, "Untitled", 300),
    value: asString(input.value, "", 2_000),
    amount: asNumber(input.amount),
    currency: asString(input.currency, "", 8) || undefined,
    days: asNumber(input.days),
    isoDate: isRealIsoDate(isoDate) ? isoDate : undefined,
    excerpt: asString(input.excerpt, "", 1_000),
    line: asNumber(input.line) ?? 0,
    ruleId: asString(input.ruleId, "manual", 60),
    confidence,
    edited: input.edited === true,
  };
}

export function sanitisePolicy(input: unknown): Policy | null {
  if (!isRecord(input)) return null;
  const now = new Date().toISOString();
  const type: PolicyType = POLICY_TYPES.includes(input.type as PolicyType) ? (input.type as PolicyType) : "other";
  const sourceKind: SourceKind = SOURCE_KINDS.includes(input.sourceKind as SourceKind) ? (input.sourceKind as SourceKind) : "import";
  const seenIds = new Set<string>();
  const fields = Array.isArray(input.fields)
    ? input.fields
        .map(sanitiseField)
        .filter((field): field is PolicyField => field !== null)
        .map((field) => {
          // Two fields with one id would be edited and deleted together.
          const unique = seenIds.has(field.id) ? { ...field, id: newId() } : field;
          seenIds.add(unique.id);
          return unique;
        })
    : [];
  const name = asString(input.name, "", 200).trim();
  if (!name && fields.length === 0) return null;
  return {
    id: asString(input.id) || newId(),
    name: name || "Untitled policy",
    insurer: asString(input.insurer, "", 200),
    type,
    policyNumber: asString(input.policyNumber, "", 60),
    sourceName: asString(input.sourceName, "", 300),
    sourceKind,
    createdAt: asTimestamp(input.createdAt, now),
    updatedAt: asTimestamp(input.updatedAt, now),
    rawText: asString(input.rawText, "", RAW_TEXT_MAX),
    fields,
    notes: asString(input.notes, "", 5_000),
  };
}

export function loadVault(store: KeyValueStore): VaultState {
  const empty: VaultState = { policies: [], selectedNeeds: [], compareIds: [] };
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return empty;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !Array.isArray(parsed.policies)) return empty;
    const policies = parsed.policies.map(sanitisePolicy).filter((policy): policy is Policy => policy !== null);
    const ids = new Set(policies.map((policy) => policy.id));
    const strings = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
    return {
      policies,
      selectedNeeds: strings(parsed.selectedNeeds),
      compareIds: strings(parsed.compareIds).filter((id) => ids.has(id)).slice(0, 4),
    };
  } catch {
    return empty;
  }
}

/** Returns an error message when the browser refuses the write (for example, a full quota). */
export function saveVault(store: KeyValueStore, state: VaultState): string | null {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify({ version: EXPORT_VERSION, ...state }));
    return null;
  } catch {
    return "The browser could not save the vault. Storage may be full: export a JSON backup and remove large policies.";
  }
}

export interface VaultExport {
  app: "PolicyLens";
  version: number;
  exportedAt: string;
  policies: Policy[];
}

export function buildJsonExport(policies: Policy[], now: Date = new Date()): string {
  const payload: VaultExport = { app: "PolicyLens", version: EXPORT_VERSION, exportedAt: now.toISOString(), policies };
  return JSON.stringify(payload, null, 2);
}

/** Parses a JSON backup. New ids are assigned so imports never overwrite existing policies. */
export function parseJsonImport(text: string): { policies: Policy[]; error: string | null; notice?: string } {
  try {
    const parsed: unknown = JSON.parse(text);
    if (isRecord(parsed) && typeof parsed.version === "number" && parsed.version > EXPORT_VERSION) {
      return {
        policies: [],
        error: `This backup was made by a newer version of PolicyLens (file format ${parsed.version}; this version reads up to ${EXPORT_VERSION}). Update PolicyLens and try again.`,
      };
    }
    const list = isRecord(parsed) ? parsed.policies : parsed;
    if (!Array.isArray(list)) return { policies: [], error: "This file is not a PolicyLens export." };
    const cut = list.filter((item) => isRecord(item) && typeof item.rawText === "string" && item.rawText.length > RAW_TEXT_MAX).length;
    const policies = list
      .map(sanitisePolicy)
      .filter((policy): policy is Policy => policy !== null)
      .map((policy) => ({ ...policy, id: newId(), sourceKind: "import" as SourceKind }));
    if (policies.length === 0) return { policies: [], error: "No policies were found in this file." };
    const notice = cut
      ? `${cut} polic${cut === 1 ? "y has" : "ies have"} source text longer than ${RAW_TEXT_MAX.toLocaleString("en-US")} characters. Only the first ${RAW_TEXT_MAX.toLocaleString("en-US")} characters were kept, so the source view stops there.`
      : undefined;
    return { policies, error: null, notice };
  } catch {
    return { policies: [], error: "This file is not valid JSON." };
  }
}
