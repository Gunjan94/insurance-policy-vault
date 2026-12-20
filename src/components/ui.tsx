import type { ReactNode } from "react";
import type { Confidence, Policy, PolicyType } from "../lib/types";
import { TYPE_LABEL } from "../lib/types";

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="logo-mark">
      <circle cx="24" cy="24" r="22" fill="#0b1b33" stroke="#c9a24b" strokeWidth="2" />
      <circle cx="24" cy="24" r="16" fill="none" stroke="#c9a24b" strokeWidth="1" strokeDasharray="2 3" />
      <circle cx="24" cy="24" r="9" fill="none" stroke="#e7d49b" strokeWidth="2" />
      <circle cx="24" cy="24" r="3.2" fill="#c9a24b" />
      <path d="M24 12v4M24 32v4M12 24h4M32 24h4" stroke="#e7d49b" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

const CONFIDENCE_LABEL: Record<Confidence, string> = {
  high: "High",
  medium: "Medium",
  low: "Low · review",
  verified: "Verified",
};

export function ConfidenceBadge({ confidence, title }: { confidence: Confidence; title?: string }) {
  return (
    <span className={`badge badge-${confidence}`} title={title}>
      {confidence === "verified" ? "✓ " : ""}
      {CONFIDENCE_LABEL[confidence]}
    </span>
  );
}

export function TypeChip({ type }: { type: PolicyType }) {
  return <span className={`type-chip type-${type}`}>{TYPE_LABEL[type]}</span>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Logo size={56} />
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: ReactNode }) {
  return (
    <header className="page-header">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      {children ? <div className="page-sub">{children}</div> : null}
    </header>
  );
}

export function PolicyPicker({
  policies,
  selected,
  onToggle,
  max,
  label,
}: {
  policies: Policy[];
  selected: string[];
  onToggle: (id: string) => void;
  max?: number;
  label: string;
}) {
  return (
    <fieldset className="picker">
      <legend>{label}</legend>
      <div className="picker-list">
        {policies.map((policy) => {
          const on = selected.includes(policy.id);
          const blocked = !on && max !== undefined && selected.length >= max;
          return (
            <label key={policy.id} className={`pick ${on ? "on" : ""} ${blocked ? "blocked" : ""}`}>
              <input type="checkbox" checked={on} disabled={blocked} onChange={() => onToggle(policy.id)} />
              <span>{policy.name}</span>
              <TypeChip type={policy.type} />
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
