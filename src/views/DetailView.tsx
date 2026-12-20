import { useEffect, useMemo, useRef, useState } from "react";
import { ConfidenceBadge, PageHeader } from "../components/ui";
import { applyFieldEdit, newManualField, verifyField } from "../lib/edit";
import { formatDuration, formatIsoDate, formatMoney } from "../lib/parse";
import { RULE_BY_ID } from "../lib/rules";
import type { Category, Policy, PolicyField, PolicyType } from "../lib/types";
import { CATEGORIES, CATEGORY_LABEL, CATEGORY_SINGULAR, POLICY_TYPES, TYPE_LABEL } from "../lib/types";
import { findExcerpt } from "../lib/util";

interface Props {
  policy: Policy;
  onSave: (policy: Policy) => void;
  onDelete: (id: string) => void;
  onBack: () => void;
}

function parsedReadout(field: PolicyField): string {
  if (field.category === "limit" && field.amount !== undefined && field.currency) return `Read as ${formatMoney(field.amount, field.currency)}`;
  if (field.days !== undefined && (field.category === "waiting" || /grace/i.test(field.label))) return `Read as ${formatDuration(field.days)}`;
  if (field.isoDate) return `Read as ${formatIsoDate(field.isoDate)}`;
  return "";
}

function SourcePanel({ rawText, excerpt, label }: { rawText: string; excerpt: string; label: string }) {
  const range = useMemo(() => findExcerpt(rawText, excerpt), [rawText, excerpt]);
  const markRef = useRef<HTMLElement>(null);
  useEffect(() => {
    markRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
  }, [range]);
  return (
    <aside className="source-panel" aria-label="Source text">
      <h2>Source text</h2>
      <p className="muted small">{excerpt ? `Highlighting: ${label}` : "Choose “Show source” on any item to highlight where it came from."}</p>
      <pre data-testid="source-text">
        {range ? (
          <>
            {rawText.slice(0, range.start)}
            <mark ref={markRef}>{rawText.slice(range.start, range.end)}</mark>
            {rawText.slice(range.end)}
          </>
        ) : (
          rawText || "No source text stored for this policy."
        )}
      </pre>
    </aside>
  );
}

interface RowProps {
  field: PolicyField;
  onChange: (patch: Partial<Pick<PolicyField, "label" | "value" | "category">>) => void;
  onVerify: () => void;
  onRemove: () => void;
  onShow: () => void;
  active: boolean;
}

function FieldRow({ field, onChange, onVerify, onRemove, onShow, active }: RowProps) {
  const rule = RULE_BY_ID[field.ruleId];
  const readout = parsedReadout(field);
  return (
    <li className={`field-row cat-${field.category} ${active ? "active" : ""}`} data-testid="field-row">
      <div className="field-main">
        <select
          className="cat-select"
          aria-label={`${field.label} category`}
          value={field.category}
          onChange={(event) => onChange({ category: event.target.value as Category })}
        >
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_SINGULAR[category]}
            </option>
          ))}
        </select>
        <input className="f-label" aria-label={`${field.label} label`} value={field.label} onChange={(event) => onChange({ label: event.target.value })} />
        <input className="f-value" aria-label={`${field.label} value`} value={field.value} onChange={(event) => onChange({ value: event.target.value })} />
        <ConfidenceBadge
          confidence={field.confidence}
          title={field.edited ? "You edited or added this item." : rule ? `${rule.title}: ${rule.description}` : "Extracted by a keyword rule."}
        />
      </div>
      <div className="field-meta">
        {readout ? <span className="readout">{readout}</span> : null}
        {field.excerpt ? (
          <blockquote>
            <span className="muted">
              {field.line ? `Line ${field.line} · ` : ""}
              {rule ? rule.title : field.ruleId}
            </span>
            “{field.excerpt}”
          </blockquote>
        ) : (
          <span className="muted">Added by you. No source excerpt.</span>
        )}
        <span className="field-actions">
          {field.excerpt ? (
            <button className="link" onClick={onShow} aria-label={`Show source for ${field.label}`}>
              Show source
            </button>
          ) : null}
          {field.confidence !== "verified" ? (
            <button className="link" onClick={onVerify} aria-label={`Mark ${field.label} as verified`}>
              Mark verified
            </button>
          ) : null}
          <button className="link danger" onClick={onRemove} aria-label={`Remove ${field.label}`}>
            Remove
          </button>
        </span>
      </div>
    </li>
  );
}

export function DetailView({ policy, onSave, onDelete, onBack }: Props) {
  const [draft, setDraft] = useState<Policy>(policy);
  const [tab, setTab] = useState<Category | "all">("all");
  const [onlyReview, setOnlyReview] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [newCategory, setNewCategory] = useState<Category>("limit");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);
  const active = draft.fields.find((field) => field.id === activeId) ?? null;

  const visible = draft.fields.filter(
    (field) => (tab === "all" || field.category === tab) && (!onlyReview || field.confidence === "low"),
  );
  const grouped = CATEGORIES.map((category) => ({ category, fields: visible.filter((field) => field.category === category) })).filter(
    (group) => group.fields.length > 0,
  );

  const updateField = (id: string, update: (field: PolicyField) => PolicyField) =>
    setDraft((current) => ({ ...current, fields: current.fields.map((field) => (field.id === id ? update(field) : field)) }));

  function save() {
    const saved = { ...draft, updatedAt: new Date().toISOString() };
    setDraft(saved);
    onSave(saved);
  }

  function addField() {
    const field = newManualField(newCategory);
    setDraft((current) => ({ ...current, fields: [...current.fields, field] }));
    setTab("all");
    setOnlyReview(false);
    setActiveId(field.id);
  }

  return (
    <section>
      <button className="link back" onClick={onBack}>
        ← Back to vault
      </button>
      <PageHeader eyebrow={`${TYPE_LABEL[draft.type]} policy · ${draft.sourceKind.toUpperCase()}`} title={draft.name || "Untitled policy"}>
        Review each extracted item against its source excerpt. Editing a value marks it as verified by you.
      </PageHeader>

      <div className="savebar" role="region" aria-label="Save changes">
        <span className={dirty ? "dirty" : "clean"} role="status">
          {dirty ? "Unsaved changes" : "All changes saved"}
        </span>
        <button className="btn primary" onClick={save} disabled={!dirty}>
          Save changes
        </button>
        <button className="btn" onClick={() => setDraft(policy)} disabled={!dirty}>
          Discard
        </button>
      </div>

      <div className="detail-grid">
        <div className="detail-main">
          <div className="meta-form">
            <label>
              Policy name
              <input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
            </label>
            <label>
              Insurer
              <input value={draft.insurer} onChange={(event) => setDraft({ ...draft, insurer: event.target.value })} />
            </label>
            <label>
              Policy number
              <input value={draft.policyNumber} onChange={(event) => setDraft({ ...draft, policyNumber: event.target.value })} />
            </label>
            <label>
              Type
              <select value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as PolicyType })}>
                {POLICY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABEL[type]}
                  </option>
                ))}
              </select>
            </label>
            <label className="wide">
              Your notes
              <textarea rows={2} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Private notes, saved with this policy" />
            </label>
          </div>

          <div className="tabs" role="tablist" aria-label="Item categories">
            <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>
              All ({draft.fields.length})
            </button>
            {CATEGORIES.map((category) => (
              <button key={category} role="tab" aria-selected={tab === category} className={tab === category ? "on" : ""} onClick={() => setTab(category)}>
                {CATEGORY_LABEL[category]} ({draft.fields.filter((field) => field.category === category).length})
              </button>
            ))}
            <label className="check review-toggle">
              <input type="checkbox" checked={onlyReview} onChange={(event) => setOnlyReview(event.target.checked)} />
              Only low confidence
            </label>
          </div>

          {grouped.length === 0 ? <p className="muted pad">Nothing to show with these filters.</p> : null}
          {grouped.map((group) => (
            <div key={group.category} className="field-group">
              <h2>{CATEGORY_LABEL[group.category]}</h2>
              <ul className="field-list">
                {group.fields.map((field) => (
                  <FieldRow
                    key={field.id}
                    field={field}
                    active={field.id === activeId}
                    onChange={(patch) => updateField(field.id, (current) => applyFieldEdit(current, patch))}
                    onVerify={() => updateField(field.id, verifyField)}
                    onRemove={() => setDraft((current) => ({ ...current, fields: current.fields.filter((item) => item.id !== field.id) }))}
                    onShow={() => setActiveId(field.id)}
                  />
                ))}
              </ul>
            </div>
          ))}

          <div className="add-field">
            <label>
              <span className="sr-only">Category for new item</span>
              <select aria-label="Category for new item" value={newCategory} onChange={(event) => setNewCategory(event.target.value as Category)}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_SINGULAR[category]}
                  </option>
                ))}
              </select>
            </label>
            <button className="btn" onClick={addField}>
              Add an item you found yourself
            </button>
          </div>

          <div className="danger-zone">
            {confirmDelete ? (
              <>
                <span>Delete “{policy.name}” from this browser?</span>
                <button className="btn danger" onClick={() => onDelete(policy.id)}>
                  Yes, delete
                </button>
                <button className="btn" onClick={() => setConfirmDelete(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button className="btn danger-outline" onClick={() => setConfirmDelete(true)}>
                Delete this policy
              </button>
            )}
          </div>
        </div>

        <SourcePanel rawText={draft.rawText} excerpt={active?.excerpt ?? ""} label={active?.label ?? ""} />
      </div>
    </section>
  );
}
