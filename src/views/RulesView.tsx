import { PageHeader } from "../components/ui";
import { RULES } from "../lib/rules";
import { CATEGORIES, CATEGORY_LABEL } from "../lib/types";

export function RulesView() {
  return (
    <section>
      <PageHeader eyebrow="No black box" title="How extraction works">
        PolicyLens uses the fixed pattern rules below. There is no AI model, no network call and no learning. The same text always gives the same result.
      </PageHeader>

      <div className="rules-intro">
        <article>
          <h2>Confidence</h2>
          <dl>
            <dt>
              <span className="badge badge-high">High</span>
            </dt>
            <dd>The wording matches the strongest pattern for that category.</dd>
            <dt>
              <span className="badge badge-medium">Medium</span>
            </dt>
            <dd>A partial match, or a date that could be read two ways.</dd>
            <dt>
              <span className="badge badge-low">Low · review</span>
            </dt>
            <dd>A weak cue. Check the excerpt before relying on it.</dd>
            <dt>
              <span className="badge badge-verified">✓ Verified</span>
            </dt>
            <dd>You confirmed or edited the item yourself.</dd>
          </dl>
        </article>
        <article>
          <h2>What it does not do</h2>
          <ul>
            <li>It does not read scanned images (no OCR).</li>
            <li>It does not judge whether cover is enough, or which policy to choose.</li>
            <li>It does not interpret medical conditions or legal wording.</li>
            <li>It does not send your documents anywhere.</li>
          </ul>
        </article>
      </div>

      {CATEGORIES.map((category) => (
        <div key={category} className="rule-group">
          <h2>{CATEGORY_LABEL[category]}</h2>
          <div className="table-wrap">
            <table className="rules-table">
              <thead>
                <tr>
                  <th scope="col">Rule</th>
                  <th scope="col">What it looks for</th>
                  <th scope="col">Confidence</th>
                  <th scope="col">Example</th>
                </tr>
              </thead>
              <tbody>
                {RULES.filter((rule) => rule.category === category).map((rule) => (
                  <tr key={rule.id}>
                    <td>
                      <strong>{rule.title}</strong>
                      <br />
                      <code>{rule.id}</code>
                    </td>
                    <td>{rule.description}</td>
                    <td>{rule.confidence}</td>
                    <td className="example">{rule.example}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </section>
  );
}
