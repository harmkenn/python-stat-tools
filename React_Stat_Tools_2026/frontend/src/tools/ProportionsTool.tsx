import { useEffect, useState } from "react";
import { apiPost, type PlotlyFigure, type TailType } from "../api/client";
import {
  DecisionBanner,
  ErrorBanner,
  NumberInput,
  SectionCard,
  SegmentedTabs,
  TailSelector,
} from "../components/ControlCard";
import { MetricGrid } from "../components/MetricGrid";
import { PlotlyChart } from "../components/PlotlyChart";

type PropMode = "One Proportion" | "Two Proportions";

interface PropResp {
  metrics: Record<string, string | number>;
  ci_level_percent: number;
  ci_lower: number;
  ci_upper: number;
  p_value: number;
  reject_null: boolean;
  figure: PlotlyFigure;
}

export function ProportionsTool() {
  const [mode, setMode] = useState<PropMode>("One Proportion");

  // One proportion
  const [x, setX] = useState(20);
  const [n, setN] = useState(25);
  const [nullP, setNullP] = useState(0.7);

  // Two proportions
  const [x1, setX1] = useState(20);
  const [n1, setN1] = useState(25);
  const [x2, setX2] = useState(30);
  const [n2, setN2] = useState(50);

  const [alpha, setAlpha] = useState(0.05);
  const [tail, setTail] = useState<TailType>("Left Tail");

  const [resp, setResp] = useState<PropResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    const promise =
      mode === "One Proportion"
        ? apiPost<PropResp>("/api/proportions/one", {
            x: Math.round(x),
            n: Math.round(n),
            null_p: nullP,
            alpha,
            tail,
          })
        : apiPost<PropResp>("/api/proportions/two", {
            x1: Math.round(x1),
            n1: Math.round(n1),
            x2: Math.round(x2),
            n2: Math.round(n2),
            alpha,
            tail,
          });

    promise
      .then((res) => {
        if (!cancelled) setResp(res);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [mode, x, n, nullP, x1, n1, x2, n2, alpha, tail]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Proportion Hypothesis Test & CI"
        right={
          <SegmentedTabs
            options={["One Proportion", "Two Proportions"] as const}
            value={mode}
            onChange={setMode}
          />
        }
      >
        {mode === "One Proportion" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <NumberInput label="Hits (x)" value={x} onChange={setX} step={1} min={0} />
            <NumberInput label="Tries (n)" value={n} onChange={setN} step={1} min={1} />
            <NumberInput label="Null (p₀)" value={nullP} onChange={setNullP} step={0.05} min={0.001} max={0.999} />
            <NumberInput label="Alpha (α)" value={alpha} onChange={setAlpha} step={0.01} min={0.001} max={0.49} />
            <TailSelector value={tail} onChange={setTail} />
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <NumberInput label="Hits 1 (x₁)" value={x1} onChange={setX1} step={1} min={0} />
              <NumberInput label="Tries 1 (n₁)" value={n1} onChange={setN1} step={1} min={1} />
              <NumberInput label="Hits 2 (x₂)" value={x2} onChange={setX2} step={1} min={0} />
              <NumberInput label="Tries 2 (n₂)" value={n2} onChange={setN2} step={1} min={1} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <NumberInput label="Alpha (α)" value={alpha} onChange={setAlpha} step={0.01} min={0.001} max={0.49} />
              <TailSelector value={tail} onChange={setTail} />
            </div>
          </div>
        )}
      </SectionCard>

      <ErrorBanner message={error} />

      {resp && (
        <>
          <DecisionBanner
            ciLevelPercent={resp.ci_level_percent}
            ciLower={resp.ci_lower}
            ciUpper={resp.ci_upper}
            pValue={resp.p_value}
            alpha={alpha}
            rejectNull={resp.reject_null}
          />
          <MetricGrid metrics={resp.metrics} />
          <PlotlyChart figure={resp.figure} />
        </>
      )}
    </div>
  );
}
