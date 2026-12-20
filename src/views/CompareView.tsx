import { useMemo, useState } from "react";
import { ConfidenceBadge, EmptyState, PageHeader, PolicyPicker } from "../components/ui";
import { comparePolicies } from "../lib/compare";
import { formatIsoDate } from "../lib/parse";
import type { Policy } from "../lib/types";
import { CATEGORIES, CATEGORY_LABEL } from "../lib/types";
import { nextDate, relativeDays } from "../lib/vault";

interface Props {
  policies: Policy[];
  compareIds: string[];
  today: string;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}

export function CompareView({ policies, compareIds, today, onToggle, onOpen }: Props) {
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const chosen = useMemo(() => compareIds.map((id) => policies.find((policy) => policy.id === id)).filter((p): p is Policy => Boolean(p)), [compareIds, policies]);
  const comparison = useMemo(() => comparePolicies(chosen), [chosen]);

  return (
    <section>
      <PageHeader eyebrow="Side by side" title="Compare policies">
        Items are lined up by name and wording. A blank cell means the rules did not find that item in the text, which is not the same as the policy not covering it.
      </PageHeader>

      {policies.length < 2 ? (
        <EmptyState title="Add at least two policies to compare">
          <p>Load the sample policies from the vault page, or upload your own.</p>
        </EmptyState>
      ) : (
        <>
          <PolicyPicker policies={policies} selected={compareIds} onToggle={onToggle} max={4} label="Choose two to four policies" />
          {chosen.length < 2 ? (
            <p className="muted pad">Pick at least two policies above.</p>
          ) : (
            <>
              <div className="row compare-controls">
                <label className="check">
                  <input type="checkbox" checked={onlyDiffs} onChange={(event) => setOnlyDiffs(event.target.checked)} />
                  Show only rows that differ
                </label>
                <span className="legend">
                  <span className="swatch diff" /> differs or missing in one policy
                </span>
              </div>
              <div className="table-wrap">
                <table className="compare-table" data-testid="compare-table">
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      {chosen.map((policy) => (
                        <th scope="col" key={policy.id}>
                          <button className="link head-link" onClick={() => onOpen(policy.id)}>
                            {policy.name}
                          </button>
                          <span className="insurer-line">{policy.insurer || "Insurer not detected"}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  {CATEGORIES.map((category) => {
                    const rows = comparison.rows.filter((row) => row.category === category && (!onlyDiffs || row.differs));
                    if (rows.length === 0) return null;
                    return (
                      <tbody key={category}>
                        <tr className="group-row">
                          <th colSpan={chosen.length + 1}>{CATEGORY_LABEL[category]}</th>
                        </tr>
                        {category === "renewal" ? (
                          <tr className="next-row">
                            <td>Next upcoming date</td>
                            {chosen.map((policy) => {
                              const next = nextDate(policy, today);
                              return (
                                <td key={policy.id}>
                                  {next ? (
                                    <>
                                      {formatIsoDate(next.iso)} <span className="muted">({relativeDays(next.days)})</span>
                                    </>
                                  ) : (
                                    <span className="missing">None found</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ) : null}
                        {rows.map((row) => (
                          <tr key={`${row.category}-${row.key}`} className={row.differs ? "differs" : ""}>
                            <td className="row-label">{row.label}</td>
                            {row.cells.map((cell, index) => (
                              <td key={chosen[index].id} className={cell ? "" : "missing-cell"} title={cell?.excerpt}>
                                {cell ? (
                                  <>
                                    <span>{cell.display}</span>
                                    <ConfidenceBadge confidence={cell.confidence} />
                                    {row.largestIndex === index ? <span className="largest">Largest figure listed</span> : null}
                                  </>
                                ) : (
                                  <span className="missing">Not found</span>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    );
                  })}
                </table>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
