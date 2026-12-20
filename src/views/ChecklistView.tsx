import { useMemo, useState } from "react";
import { EmptyState, PageHeader, PolicyPicker } from "../components/ui";
import { NEEDS, NEED_GROUPS, STATUS_LABEL, buildQuestions, evaluateChecklist, questionsToText } from "../lib/checklist";
import type { Policy } from "../lib/types";

interface Props {
  policies: Policy[];
  selectedNeeds: string[];
  onNeedsChange: (ids: string[]) => void;
}

export function ChecklistView({ policies, selectedNeeds, onNeedsChange }: Props) {
  const [pickedIds, setPickedIds] = useState<string[]>(() => policies.slice(0, 4).map((policy) => policy.id));
  const [copied, setCopied] = useState(false);
  const chosen = useMemo(() => pickedIds.map((id) => policies.find((policy) => policy.id === id)).filter((p): p is Policy => Boolean(p)), [pickedIds, policies]);
  const results = useMemo(() => evaluateChecklist(chosen, selectedNeeds), [chosen, selectedNeeds]);
  const questions = useMemo(() => buildQuestions(chosen, selectedNeeds), [chosen, selectedNeeds]);

  const toggleNeed = (id: string) =>
    onNeedsChange(selectedNeeds.includes(id) ? selectedNeeds.filter((item) => item !== id) : [...selectedNeeds, id]);
  const togglePolicy = (id: string) => setPickedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  async function copy() {
    try {
      await navigator.clipboard.writeText(questionsToText(questions));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section>
      <PageHeader eyebrow="Your needs, your questions" title="Coverage gap checklist">
        Tick the things that matter to you. PolicyLens shows whether each policy’s text mentions them and drafts questions for the insurer. It never recommends a policy.
      </PageHeader>

      <div className="checklist-grid">
        <div className="needs-panel">
          <h2>What do you want to check?</h2>
          {NEED_GROUPS.map((group) => (
            <fieldset key={group.id} className="need-group">
              <legend>{group.label}</legend>
              {NEEDS.filter((need) => need.group === group.id).map((need) => (
                <label key={need.id} className="check need">
                  <input type="checkbox" checked={selectedNeeds.includes(need.id)} onChange={() => toggleNeed(need.id)} />
                  {need.label}
                </label>
              ))}
            </fieldset>
          ))}
          <button className="link" onClick={() => onNeedsChange([])} disabled={selectedNeeds.length === 0}>
            Clear selection
          </button>
        </div>

        <div className="results-panel">
          {policies.length === 0 ? (
            <EmptyState title="No policies yet">
              <p>Add or load policies, then come back to run the checklist.</p>
            </EmptyState>
          ) : (
            <>
              <PolicyPicker policies={policies} selected={pickedIds} onToggle={togglePolicy} label="Policies to check" />
              {selectedNeeds.length === 0 || chosen.length === 0 ? (
                <p className="muted pad">Select at least one need and one policy.</p>
              ) : (
                <>
                  <div className="table-wrap">
                    <table className="compare-table" data-testid="checklist-table">
                      <thead>
                        <tr>
                          <th scope="col">Need</th>
                          {chosen.map((policy) => (
                            <th scope="col" key={policy.id}>
                              {policy.name}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {results.map((row) => (
                          <tr key={row[0].need.id}>
                            <td className="row-label">{row[0].need.label}</td>
                            {row.map((result) => (
                              <td key={result.policyId} className={`status-${result.status}`}>
                                <strong>{STATUS_LABEL[result.status]}</strong>
                                <ul className="status-detail">
                                  {result.limits.slice(0, 2).map((field) => (
                                    <li key={field.id}>Limit: {field.label} · {field.value}</li>
                                  ))}
                                  {result.exclusions.slice(0, 2).map((field) => (
                                    <li key={field.id}>Exclusion: {field.value}</li>
                                  ))}
                                  {result.waiting.slice(0, 2).map((field) => (
                                    <li key={field.id}>Waiting: {field.label} · {field.value}</li>
                                  ))}
                                  {result.status === "text-only" ? <li>“{result.snippet}”</li> : null}
                                </ul>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="questions" data-testid="questions">
                    <div className="row between">
                      <h2>Questions to ask the insurer</h2>
                      <button className="btn" onClick={() => void copy()}>
                        {copied ? "Copied" : "Copy all questions"}
                      </button>
                    </div>
                    {chosen.map((policy) => {
                      const own = questions.filter((question) => question.policyId === policy.id);
                      return (
                        <div key={policy.id} className="question-block">
                          <h3>{policy.name}</h3>
                          <ol>
                            {own.map((question, index) => (
                              <li key={`${question.text}-${index}`}>
                                <span className="topic">{question.topic}</span> {question.text}
                              </li>
                            ))}
                          </ol>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
