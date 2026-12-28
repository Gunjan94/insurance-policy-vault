import { useRef, useState } from "react";
import { EmptyState, PageHeader, PolicyPicker } from "../components/ui";
import { buildCsv, buildHtmlReport } from "../lib/exporters";
import { buildJsonExport, parseJsonImport } from "../lib/storage";
import type { Policy } from "../lib/types";
import { downloadText } from "../lib/vault";

interface Props {
  policies: Policy[];
  selectedNeeds: string[];
  onImport: (policies: Policy[]) => void;
  onClear: () => void;
  notify: (message: string) => void;
}

export function ExportView({ policies, selectedNeeds, onImport, onClear, notify }: Props) {
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [importError, setImportError] = useState("");
  const importRef = useRef<HTMLInputElement>(null);
  const pickedIds = policies.filter((policy) => !excludedIds.includes(policy.id)).map((policy) => policy.id);
  const chosen = policies.filter((policy) => pickedIds.includes(policy.id));
  const stamp = new Date().toISOString().slice(0, 10);

  const toggle = (id: string) => setExcludedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  async function importFile(file: File | undefined) {
    if (!file) return;
    const { policies: imported, error, notice } = parseJsonImport(await file.text());
    if (error) {
      setImportError(error);
    } else {
      setImportError("");
      onImport(imported);
      notify(`Imported ${imported.length} polic${imported.length === 1 ? "y" : "ies"}.${notice ? ` ${notice}` : ""}`);
    }
    if (importRef.current) importRef.current.value = "";
  }

  return (
    <section>
      <PageHeader eyebrow="Take it with you" title="Export">
        Files are created in your browser and saved to your computer. The HTML report is one file with no scripts, so it opens offline.
      </PageHeader>

      {policies.length === 0 ? (
        <EmptyState title="Nothing to export yet">
          <p>Add or load policies first. You can still import a JSON backup below.</p>
        </EmptyState>
      ) : (
        <>
          <PolicyPicker policies={policies} selected={pickedIds} onToggle={toggle} label="Include these policies" />
          <p className="muted">
            {chosen.length} selected · comparison {chosen.length > 1 ? "included" : "needs two or more"} · checklist {selectedNeeds.length > 0 ? `with ${selectedNeeds.length} need${selectedNeeds.length === 1 ? "" : "s"}` : "not included (select needs on the Checklist page)"}
          </p>
          <div className="export-grid">
            <article className="export-card">
              <h2>HTML report</h2>
              <p>Standalone, printable report with extracted terms, source excerpts, comparison and insurer questions.</p>
              <button
                className="btn primary"
                disabled={chosen.length === 0}
                onClick={() => downloadText(`policylens-report-${stamp}.html`, buildHtmlReport({ policies: chosen, needIds: selectedNeeds }), "text/html")}
              >
                Download HTML report
              </button>
            </article>
            <article className="export-card">
              <h2>CSV</h2>
              <p>One row per extracted item, with source excerpt and confidence. Opens in any spreadsheet.</p>
              <button className="btn primary" disabled={chosen.length === 0} onClick={() => downloadText(`policylens-items-${stamp}.csv`, buildCsv(chosen), "text/csv")}>
                Download CSV
              </button>
            </article>
            <article className="export-card">
              <h2>JSON backup</h2>
              <p>Full copy including source text and your edits. Use it to move the vault to another browser.</p>
              <button className="btn primary" disabled={chosen.length === 0} onClick={() => downloadText(`policylens-vault-${stamp}.json`, buildJsonExport(chosen), "application/json")}>
                Download JSON
              </button>
            </article>
          </div>
        </>
      )}

      <div className="export-grid second">
        <article className="export-card">
          <h2>Import JSON backup</h2>
          <p>Imported policies are added alongside the ones you have. Nothing is overwritten.</p>
          <label className="btn file-btn">
            Choose backup file
            <input ref={importRef} type="file" accept=".json,application/json" aria-label="Import JSON backup" onChange={(event) => void importFile(event.target.files?.[0])} />
          </label>
          {importError ? (
            <p className="error" role="alert">
              {importError}
            </p>
          ) : null}
        </article>
        <article className="export-card">
          <h2>Erase the vault</h2>
          <p>Removes every policy from this browser. Export a JSON backup first if you may need them again.</p>
          {confirmClear ? (
            <div className="row">
              <button
                className="btn danger"
                onClick={() => {
                  onClear();
                  setConfirmClear(false);
                }}
              >
                Yes, erase everything
              </button>
              <button className="btn" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="btn danger-outline" disabled={policies.length === 0} onClick={() => setConfirmClear(true)}>
              Erase vault…
            </button>
          )}
        </article>
      </div>
    </section>
  );
}
