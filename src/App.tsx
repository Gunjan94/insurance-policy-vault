import { useCallback, useEffect, useMemo, useState } from "react";
import { Logo } from "./components/ui";
import { extractPolicy } from "./lib/extract";
import { todayIso } from "./lib/parse";
import { SAMPLES, sampleText } from "./lib/samples";
import { loadVault, saveVault } from "./lib/storage";
import type { Policy, VaultState } from "./lib/types";
import { AddView } from "./views/AddView";
import { ChecklistView } from "./views/ChecklistView";
import { CompareView } from "./views/CompareView";
import { DetailView } from "./views/DetailView";
import { ExportView } from "./views/ExportView";
import { RulesView } from "./views/RulesView";
import { VaultView } from "./views/VaultView";

type View = "vault" | "add" | "detail" | "compare" | "checklist" | "export" | "rules";

const NAV: { id: Exclude<View, "detail">; label: string; hint: string }[] = [
  { id: "vault", label: "Vault", hint: "Your policies" },
  { id: "add", label: "Add policy", hint: "Upload or paste" },
  { id: "compare", label: "Compare", hint: "Side by side" },
  { id: "checklist", label: "Checklist", hint: "Questions to ask" },
  { id: "export", label: "Export", hint: "Report, CSV, JSON" },
  { id: "rules", label: "How it works", hint: "The rules used" },
];

export default function App() {
  const [vault, setVault] = useState<VaultState>(() => loadVault(window.localStorage));
  const [view, setView] = useState<View>("vault");
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const today = useMemo(() => todayIso(), []);

  useEffect(() => {
    const error = saveVault(window.localStorage, vault);
    if (error) setToast(error);
  }, [vault]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(""), toast.length > 90 ? 12_000 : 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((message: string) => setToast(message), []);

  const addPolicies = useCallback((policies: Policy[]) => {
    setVault((current) => ({ ...current, policies: [...policies, ...current.policies] }));
  }, []);

  const loadSamples = useCallback(() => {
    setVault((current) => {
      const have = new Set(current.policies.map((policy) => policy.sourceName));
      const fresh = SAMPLES.filter((sample) => !have.has(`${sample.id}.txt`)).map((sample) =>
        extractPolicy(sampleText(sample), { sourceName: `${sample.id}.txt`, sourceKind: "sample" }),
      );
      return { ...current, policies: [...fresh, ...current.policies] };
    });
    setView("vault");
    notify("Sample policies loaded. The wording is fictitious.");
  }, [notify]);

  const savePolicy = useCallback(
    (policy: Policy) => {
      setVault((current) => ({ ...current, policies: current.policies.map((item) => (item.id === policy.id ? policy : item)) }));
      notify("Changes saved to this browser.");
    },
    [notify],
  );

  const deletePolicy = useCallback(
    (id: string) => {
      setVault((current) => ({
        ...current,
        policies: current.policies.filter((policy) => policy.id !== id),
        compareIds: current.compareIds.filter((item) => item !== id),
      }));
      setOpenId(null);
      setView("vault");
      notify("Policy deleted.");
    },
    [notify],
  );

  const toggleCompare = useCallback((id: string) => {
    setVault((current) => {
      if (current.compareIds.includes(id)) return { ...current, compareIds: current.compareIds.filter((item) => item !== id) };
      if (current.compareIds.length >= 4) return current;
      return { ...current, compareIds: [...current.compareIds, id] };
    });
  }, []);

  const open = useCallback((id: string) => {
    setOpenId(id);
    setView("detail");
    window.scrollTo({ top: 0 });
  }, []);

  const go = (next: View) => {
    setView(next);
    window.scrollTo({ top: 0 });
  };

  const current = vault.policies.find((policy) => policy.id === openId) ?? null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <Logo size={44} />
          <div>
            <div className="brand-name">PolicyLens</div>
            <div className="brand-sub">Private policy vault</div>
          </div>
        </div>
        <nav aria-label="Main">
          {NAV.map((item) => (
            <button key={item.id} className={`nav-item ${view === item.id || (view === "detail" && item.id === "vault") ? "on" : ""}`} onClick={() => go(item.id)} aria-current={view === item.id ? "page" : undefined}>
              <span className="nav-label">{item.label}</span>
              <span className="nav-hint">{item.hint}</span>
              {item.id === "vault" ? <span className="nav-count">{vault.policies.length}</span> : null}
              {item.id === "compare" && vault.compareIds.length > 0 ? <span className="nav-count">{vault.compareIds.length}</span> : null}
            </button>
          ))}
        </nav>
        <div className="lock-note">
          <strong>Stays on this device.</strong>
          <span>No uploads, no account, no analytics. Data lives in this browser’s local storage.</span>
        </div>
      </aside>

      <main className="main">
        {view === "vault" && (
          <VaultView
            policies={vault.policies}
            compareIds={vault.compareIds}
            today={today}
            onOpen={open}
            onToggleCompare={toggleCompare}
            onLoadSamples={loadSamples}
            onAdd={() => go("add")}
          />
        )}
        {view === "add" && <AddView onAdd={addPolicies} onOpen={open} onLoadSamples={loadSamples} />}
        {view === "detail" && current && <DetailView key={current.id} policy={current} onSave={savePolicy} onDelete={deletePolicy} onBack={() => go("vault")} />}
        {view === "detail" && !current && (
          <p>
            That policy no longer exists. <button className="link" onClick={() => go("vault")}>Back to vault</button>
          </p>
        )}
        {view === "compare" && <CompareView policies={vault.policies} compareIds={vault.compareIds} today={today} onToggle={toggleCompare} onOpen={open} />}
        {view === "checklist" && (
          <ChecklistView policies={vault.policies} selectedNeeds={vault.selectedNeeds} onNeedsChange={(ids) => setVault((state) => ({ ...state, selectedNeeds: ids }))} />
        )}
        {view === "export" && (
          <ExportView
            policies={vault.policies}
            selectedNeeds={vault.selectedNeeds}
            onImport={addPolicies}
            onClear={() => {
              setVault({ policies: [], selectedNeeds: vault.selectedNeeds, compareIds: [] });
              notify("Vault erased.");
            }}
            notify={notify}
          />
        )}
        {view === "rules" && <RulesView />}

        <footer className="disclaimer">
          PolicyLens reads policy text with keyword rules and can be wrong. It is not insurance, medical or legal advice and recommends no product. Confirm every figure with your insurer.
        </footer>
      </main>

      {toast ? (
        <div className="toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
