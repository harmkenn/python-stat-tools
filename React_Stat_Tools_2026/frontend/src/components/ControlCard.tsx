import type { ReactNode } from "react";
import type { TailType } from "../api/client";

export function SectionCard({
  title,
  subtitle,
  right,
  children,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      {(title || right) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-900">{title}</h2>}
            {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T;
  onChange: (val: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
      {options.map((opt) => {
        const active = opt === value;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt)}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              active
                ? "bg-white text-blue-700 shadow-xs ring-1 ring-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {opt}
          </button>
        );
      })}
    </div>
  );
}

export function FieldLabel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-slate-700">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function NumberInput({
  label,
  value,
  onChange,
  step = "any",
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (val: number) => void;
  step?: string | number;
  min?: number;
  max?: number;
}) {
  return (
    <FieldLabel label={label}>
      <input
        type="number"
        value={Number.isFinite(value) ? value : ""}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onChange(parsed);
        }}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
      />
    </FieldLabel>
  );
}

export function SelectInput({
  label,
  value,
  options,
  onChange,
  allowNone = false,
  noneLabel = "None",
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  allowNone?: boolean;
  noneLabel?: string;
}) {
  return (
    <FieldLabel label={label}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
      >
        {allowNone && <option value="">{noneLabel}</option>}
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </FieldLabel>
  );
}

export function TailSelector({
  value,
  onChange,
}: {
  value: TailType;
  onChange: (val: TailType) => void;
}) {
  return (
    <FieldLabel label="Test Type">
      <SegmentedTabs
        options={["Left Tail", "Two Tails", "Right Tail"] as const}
        value={value}
        onChange={onChange}
      />
    </FieldLabel>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
      {message}
    </div>
  );
}

export function DecisionBanner({
  ciLevelPercent,
  ciLower,
  ciUpper,
  pValue,
  alpha,
  rejectNull,
}: {
  ciLevelPercent?: number;
  ciLower?: number;
  ciUpper?: number;
  pValue: number;
  alpha: number;
  rejectNull: boolean;
}) {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        rejectNull
          ? "border-emerald-200 bg-emerald-50/70 text-emerald-900"
          : "border-slate-200 bg-slate-50 text-slate-800"
      }`}
    >
      <div>
        <span className="font-semibold">
          {rejectNull ? "Reject H₀" : "Fail to reject H₀"}
        </span>{" "}
        <span className="text-xs opacity-80">
          (p = {pValue < 0.0001 ? pValue.toExponential(3) : pValue.toFixed(4)}{" "}
          {rejectNull ? "<" : "≥"} α = {alpha})
        </span>
      </div>
      {ciLevelPercent !== undefined && ciLower !== undefined && ciUpper !== undefined && (
        <div className="font-mono text-xs sm:text-sm">
          <span className="font-sans font-medium">{ciLevelPercent}% CI:</span> (
          {ciLower.toFixed(4)}, {ciUpper.toFixed(4)})
        </div>
      )}
    </div>
  );
}
