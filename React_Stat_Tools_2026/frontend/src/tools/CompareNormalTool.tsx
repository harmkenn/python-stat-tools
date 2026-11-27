import { useEffect, useState } from "react";
import { apiPost, formatNumber, type PlotlyFigure } from "../api/client";
import { ErrorBanner, NumberInput, SectionCard } from "../components/ControlCard";
import { PlotlyChart } from "../components/PlotlyChart";

interface CompareResp {
  figure: PlotlyFigure;
  summary: Record<string, string | number>[];
}

export function CompareNormalTool() {
  const [meanA, setMeanA] = useState(0);
  const [stdA, setStdA] = useState(1);
  const [meanB, setMeanB] = useState(1);
  const [stdB, setStdB] = useState(1);

  const [resp, setResp] = useState<CompareResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    apiPost<CompareResp>("/api/normal/compare", {
      mean_a: meanA,
      std_a: stdA,
      mean_b: meanB,
      std_b: stdB,
    })
      .then((res) => {
        if (!cancelled) setResp(res);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [meanA, stdA, meanB, stdB]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <SectionCard title="Distribution A" subtitle="Cyan curve & quartile lines">
          <div className="grid grid-cols-2 gap-3">
            <NumberInput label="Mean A (μ)" value={meanA} onChange={setMeanA} step={0.5} />
            <NumberInput label="Std Dev A (σ)" value={stdA} onChange={setStdA} step={0.1} min={0.001} />
          </div>
        </SectionCard>
        <SectionCard title="Distribution B" subtitle="Pink curve & quartile lines">
          <div className="grid grid-cols-2 gap-3">
            <NumberInput label="Mean B (μ)" value={meanB} onChange={setMeanB} step={0.5} />
            <NumberInput label="Std Dev B (σ)" value={stdB} onChange={setStdB} step={0.1} min={0.001} />
          </div>
        </SectionCard>
      </div>

      <ErrorBanner message={error} />
      <PlotlyChart figure={resp?.figure} />

      {resp?.summary && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-sm font-semibold text-slate-800">
            Quartile Comparison
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {Object.keys(resp.summary[0]).map((k) => (
                    <th key={k} className="px-4 py-2.5 font-semibold">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {resp.summary.map((row, idx) => (
                  <tr key={idx}>
                    {Object.entries(row).map(([k, v], cIdx) => (
                      <td
                        key={k}
                        className={`px-4 py-2.5 ${
                          cIdx === 0 ? "font-semibold text-slate-800" : "font-mono text-slate-700"
                        }`}
                      >
                        {formatNumber(v, 4)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
