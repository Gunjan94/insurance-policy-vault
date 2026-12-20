import { useMemo, useState } from "react";
import { ConfidenceBadge, EmptyState, PageHeader, TypeChip } from "../components/ui";
import { formatIsoDate } from "../lib/parse";
import type { Policy } from "../lib/types";
import { CATEGORY_SINGULAR, POLICY_TYPES, TYPE_LABEL } from "../lib/types";
import type { SortKey, VaultFilters } from "../lib/vault";
import { DEFAULT_FILTERS, countByCategory, filterPolicies, needsReviewCount, nextDate, relativeDays } from "../lib/vault";

interface Props {
  policies: Policy[];
  compareIds: string[];
  today: string;
  onOpen: (id: string) => void;
  onToggleCompare: (id: string) => void;
  onLoadSamples: () => void;
  onAdd: () => void;
}

export function VaultView({ policies, compareIds, today, onOpen, onToggleCompare, onLoadSamples, onAdd }: Props) {
  const [filters, setFilters] = useState<VaultFilters>(DEFAULT_FILTERS);
  const hits = useMemo(() => filterPolicies(policies, filters, today), [policies, filters, today]);
  const patch = (next: Partial<VaultFilters>) => setFilters((current) => ({ ...current, ...next }));
  const filtered = filters.query || filters.type !== "all" || filters.needsReview || filters.renewingSoon;

  return (
    <section>
      <PageHeader eyebrow="Private vault" title="Your policies">
        Everything here stays in this browser. Nothing is uploaded, and no account is needed.
      </PageHeader>

      {policies.length === 0 ? (
        <EmptyState title="The vault is empty">
          <p>Add a health, life or travel policy as a PDF, DOCX or TXT file, or load four fictitious samples to explore.</p>
          <div className="row">
            <button className="btn primary" onClick={onAdd}>
              Add a policy
            </button>
            <button className="btn" onClick={onLoadSamples}>
              Load sample policies
            </button>
          </div>
        </EmptyState>
      ) : (
        <>
          <div className="toolbar" role="search">
            <label className="search">
              <span className="sr-only">Search policies</span>
              <input
                type="search"
                placeholder="Search name, insurer, limit, exclusion…"
                value={filters.query}
                onChange={(event) => patch({ query: event.target.value })}
                aria-label="Search policies"
              />
            </label>
            <label>
              <span className="sr-only">Policy type</span>
              <select aria-label="Filter by type" value={filters.type} onChange={(event) => patch({ type: event.target.value as VaultFilters["type"] })}>
                <option value="all">All types</option>
                {POLICY_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {TYPE_LABEL[type]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="sr-only">Sort</span>
              <select aria-label="Sort policies" value={filters.sort} onChange={(event) => patch({ sort: event.target.value as SortKey })}>
                <option value="recent">Recently updated</option>
                <option value="name">Name A–Z</option>
                <option value="renewal">Next renewal first</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={filters.needsReview} onChange={(event) => patch({ needsReview: event.target.checked })} />
              Needs review
            </label>
            <label className="check">
              <input type="checkbox" checked={filters.renewingSoon} onChange={(event) => patch({ renewingSoon: event.target.checked })} />
              Dates within 90 days
            </label>
          </div>
          <p className="muted result-count" aria-live="polite">
            Showing {hits.length} of {policies.length} polic{policies.length === 1 ? "y" : "ies"}
            {filtered ? (
              <button className="link" onClick={() => setFilters(DEFAULT_FILTERS)}>
                Clear filters
              </button>
            ) : null}
          </p>

          {hits.length === 0 ? (
            <EmptyState title="No policy matches">
              <p>Try fewer words, or clear the filters.</p>
            </EmptyState>
          ) : (
            <div className="card-grid">
              {hits.map(({ policy, matches }) => {
                const counts = countByCategory(policy);
                const next = nextDate(policy, today);
                const review = needsReviewCount(policy);
                const inCompare = compareIds.includes(policy.id);
                return (
                  <article key={policy.id} className={`policy-card type-edge-${policy.type}`} data-testid="policy-card">
                    <div className="card-top">
                      <TypeChip type={policy.type} />
                      <span className="muted small">{policy.sourceKind.toUpperCase()}</span>
                    </div>
                    <h2>{policy.name}</h2>
                    <p className="insurer">{policy.insurer || "Insurer not detected"}</p>
                    <dl className="counts">
                      <div>
                        <dt>Limits</dt>
                        <dd>{counts.limit}</dd>
                      </div>
                      <div>
                        <dt>Exclusions</dt>
                        <dd>{counts.exclusion}</dd>
                      </div>
                      <div>
                        <dt>Waiting</dt>
                        <dd>{counts.waiting}</dd>
                      </div>
                      <div>
                        <dt>Dates</dt>
                        <dd>{counts.renewal}</dd>
                      </div>
                    </dl>
                    <p className="next-date">
                      {next ? (
                        <>
                          <strong>{next.label}:</strong> {formatIsoDate(next.iso)} <span className="muted">({relativeDays(next.days)})</span>
                        </>
                      ) : (
                        <span className="muted">No upcoming date found</span>
                      )}
                    </p>
                    {review > 0 ? (
                      <p className="review-flag">
                        <ConfidenceBadge confidence="low" /> {review} item{review === 1 ? "" : "s"} to check
                      </p>
                    ) : null}
                    {filters.query && matches.length > 0 ? (
                      <ul className="matches">
                        {matches.map((field) => (
                          <li key={field.id}>
                            <span className="muted">{CATEGORY_SINGULAR[field.category]}:</span> {field.label} · {field.value}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="card-actions">
                      <button className="btn primary small" onClick={() => onOpen(policy.id)} aria-label={`Open ${policy.name}`}>
                        Open
                      </button>
                      <label className="check small">
                        <input type="checkbox" checked={inCompare} onChange={() => onToggleCompare(policy.id)} aria-label={`Compare ${policy.name}`} />
                        Compare
                      </label>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
