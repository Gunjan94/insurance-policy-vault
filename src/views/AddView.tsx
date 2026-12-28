import { useRef, useState } from "react";
import type { DragEvent } from "react";
import { PageHeader } from "../components/ui";
import { extractPolicy } from "../lib/extract";
import { ACCEPTED_EXTENSIONS, FileExtractionError, extractTextFromFile, sourceKindFor } from "../lib/fileText";
import type { Policy } from "../lib/types";
import { RAW_TEXT_MAX } from "../lib/types";

interface Props {
  onAdd: (policies: Policy[]) => void;
  onOpen: (id: string) => void;
  onLoadSamples: () => void;
}

interface Result {
  name: string;
  status: "ok" | "error";
  message: string;
  policyId?: string;
}

/** Only the first RAW_TEXT_MAX characters are stored, so the source view cannot show text past that point. */
function truncationNote(text: string): string {
  return text.length > RAW_TEXT_MAX ? `. Only the first ${RAW_TEXT_MAX.toLocaleString("en-US")} characters are kept, so the source view stops there` : "";
}

export function AddView({ onAdd, onOpen, onLoadSamples }: Props) {
  const [results, setResults] = useState<Result[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pasted, setPasted] = useState("");
  const [pastedName, setPastedName] = useState("");
  const [pasteError, setPasteError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function ingest(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    const added: Policy[] = [];
    const outcome: Result[] = [];
    for (const file of files) {
      try {
        const text = await extractTextFromFile(file);
        const policy = extractPolicy(text, { sourceName: file.name, sourceKind: sourceKindFor(file.name) });
        added.push(policy);
        outcome.push({
          name: file.name,
          status: "ok",
          policyId: policy.id,
          message: `${policy.fields.length} item${policy.fields.length === 1 ? "" : "s"} extracted from ${text.length.toLocaleString("en-US")} characters${truncationNote(text)}`,
        });
      } catch (error) {
        const message = error instanceof FileExtractionError ? error.message : `${file.name} could not be read.`;
        outcome.push({ name: file.name, status: "error", message });
      }
    }
    if (added.length) onAdd(added);
    setResults(outcome);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function submitPaste() {
    const text = pasted.trim();
    if (text.length < 40) {
      setPasteError("Paste at least a few lines of policy text.");
      return;
    }
    setPasteError("");
    const policy = extractPolicy(text, { sourceName: pastedName.trim() || "Pasted text", sourceKind: "paste" });
    if (pastedName.trim()) policy.name = pastedName.trim();
    onAdd([policy]);
    setResults([
      { name: policy.name, status: "ok", policyId: policy.id, message: `${policy.fields.length} item${policy.fields.length === 1 ? "" : "s"} extracted from pasted text${truncationNote(text)}` },
    ]);
    setPasted("");
    setPastedName("");
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    void ingest(Array.from(event.dataTransfer.files));
  }

  return (
    <section>
      <PageHeader eyebrow="Add to the vault" title="Bring in a policy">
        Files are read in your browser with PDF.js and Mammoth. Scanned PDFs have no text layer: paste their text instead.
      </PageHeader>

      <div className="two-col">
        <div
          className={`dropzone ${dragging ? "dragging" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <h2>Upload files</h2>
          <p>Drop PDF, DOCX or TXT files here, or choose them.</p>
          <label className="btn primary file-btn">
            Choose files
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPTED_EXTENSIONS.join(",")}
              data-testid="file-input"
              aria-label="Upload policy files"
              onChange={(event) => void ingest(Array.from(event.target.files ?? []))}
            />
          </label>
          <p className="muted small">PDF · DOCX · TXT · MD, up to 10 MB each</p>
          {busy ? <p role="status">Reading files…</p> : null}
        </div>

        <div className="paste-box">
          <h2>Paste text</h2>
          <label>
            Policy name (optional)
            <input value={pastedName} onChange={(event) => setPastedName(event.target.value)} placeholder="e.g. Employer group health plan" />
          </label>
          <label>
            Policy text
            <textarea
              rows={9}
              value={pasted}
              onChange={(event) => setPasted(event.target.value)}
              placeholder="Paste the schedule of benefits, exclusions, waiting periods and dates…"
            />
          </label>
          {pasteError ? (
            <p className="error" role="alert">
              {pasteError}
            </p>
          ) : null}
          <button className="btn primary" onClick={submitPaste}>
            Extract terms
          </button>
        </div>
      </div>

      {results.length > 0 ? (
        <div className="results" aria-live="polite">
          <h2>Results</h2>
          <ul>
            {results.map((result, index) => (
              <li key={`${result.name}-${index}`} className={`result ${result.status}`}>
                <span className="result-name">{result.name}</span>
                <span className="muted">{result.message}</span>
                {result.policyId ? (
                  <button className="btn small" onClick={() => onOpen(result.policyId!)} aria-label={`Review ${result.name}`}>
                    Review fields
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="muted samples-line">
        Just exploring? <button className="link" onClick={onLoadSamples}>Load four fictitious sample policies</button>.
      </p>
    </section>
  );
}
