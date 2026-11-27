import { formatNumber } from "../api/client";

interface MetricGridProps {
  metrics: Record<string, string | number | null | undefined>;
  highlightKeys?: string[];
}

export function MetricGrid({ metrics, highlightKeys = ["p-Value", "p (slope)", "P-Value"] }: MetricGridProps) {
  const entries = Object.entries(metrics);
  if (entries.length === 0) return null;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {entries.map(([label, value]) => {
        const isHighlighted = highlightKeys.includes(label);
        return (
          <div
            key={label}
            className={`rounded-xl border px-3.5 py-3 shadow-xs ${
              isHighlighted
                ? "border-blue-200 bg-blue-50/60"
                : "border-slate-200 bg-white"
            }`}
          >
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              {label}
            </div>
            <div
              className={`mt-1 truncate font-mono text-base font-semibold ${
                isHighlighted ? "text-blue-700" : "text-slate-900"
              }`}
              title={formatNumber(value, 6)}
            >
              {formatNumber(value, 4)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
