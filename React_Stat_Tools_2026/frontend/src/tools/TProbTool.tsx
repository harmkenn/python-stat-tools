import { useEffect, useState } from "react";
import { apiPost, formatNumber, type PlotlyFigure } from "../api/client";
import {
  ErrorBanner,
  FieldLabel,
  NumberInput,
  SectionCard,
  SegmentedTabs,
} from "../components/ControlCard";
import { MetricGrid } from "../components/MetricGrid";
import { PlotlyChart } from "../components/PlotlyChart";

type Mode = "t to Probability" | "Probability to t";
type ShadeRegion = "Left" | "Center" | "Right";

interface TToProbResp {
  total_probability: number;
  left_t: number;
  right_t: number;
  df: number;
  figure: PlotlyFigure;
}

interface ProbToTResp {
  t_score: number;
  t_left: number;
  t_right: number | null;
  df: number;
  shade: ShadeRegion;
  figure: PlotlyFigure;
}

export function TProbTool() {
  const [mode, setMode] = useState<Mode>("t to Probability");
  const [df, setDf] = useState(2);

  // t -> P
  const [leftT, setLeftT] = useState(-1);
  const [rightT, setRightT] = useState(1);
  const [shadeLeft, setShadeLeft] = useState(false);
  const [shadeCenter, setShadeCenter] = useState(true);
  const [shadeRight, setShadeRight] = useState(false);

  // P -> t
  const [probPct, setProbPct] = useState(40);
  const [shade, setShade] = useState<ShadeRegion>("Left");

  const [tResp, setTResp] = useState<TToProbResp | null>(null);
  const [pResp, setPResp] = useState<ProbToTResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    if (mode === "t to Probability") {
      apiPost<TToProbResp>("/api/t/t-to-prob", {
        left_t: leftT,
        right_t: rightT,
        df,
        shade_left: shadeLeft,
        shade_center: shadeCenter,
        shade_right: shadeRight,
      })
        .then((res) => {
          if (!cancelled) setTResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    } else {
      apiPost<ProbToTResp>("/api/t/prob-to-t", {
        probability: probPct,
        df,
        shade,
      })
        .then((res) => {
          if (!cancelled) setPResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [mode, df, leftT, rightT, shadeLeft, shadeCenter, shadeRight, probPct, shade]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Student's t Probability Calculator"
        subtitle="Dashed gray curve shows Standard Normal for comparison"
        right={
          <SegmentedTabs
            options={["t to Probability", "Probability to t"] as const}
            value={mode}
            onChange={setMode}
          />
        }
      >
        {mode === "t to Probability" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <NumberInput label="Degrees of Freedom (df)" value={df} onChange={setDf} step={1} min={1} />
            <NumberInput label="Left t" value={leftT} onChange={setLeftT} step={0.1} />
            <NumberInput label="Right t" value={rightT} onChange={setRightT} step={0.1} />
            <FieldLabel label="Shade Regions">
              <div className="mt-1 flex flex-wrap gap-2">
                {[
                  { label: "Left", checked: shadeLeft, toggle: () => setShadeLeft((v) => !v) },
                  { label: "Center", checked: shadeCenter, toggle: () => setShadeCenter((v) => !v) },
                  { label: "Right", checked: shadeRight, toggle: () => setShadeRight((v) => !v) },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={item.toggle}
                      className="accent-blue-600"
                    />
                    {item.label}
                  </label>
                ))}
              </div>
            </FieldLabel>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NumberInput label="Degrees of Freedom (df)" value={df} onChange={setDf} step={1} min={1} />
            <NumberInput label="Probability (%)" value={probPct} onChange={setProbPct} step={1} min={0.01} max={99.99} />
            <FieldLabel label="Shade">
              <SegmentedTabs
                options={["Left", "Center", "Right"] as const}
                value={shade}
                onChange={setShade}
              />
            </FieldLabel>
          </div>
        )}
      </SectionCard>

      <ErrorBanner message={error} />

      {mode === "t to Probability" && tResp && (
        <>
          <MetricGrid
            metrics={{
              "Total Probability": tResp.total_probability,
              Percentage: `${formatNumber(tResp.total_probability * 100, 3)}%`,
              df: tResp.df,
              Interval: `[${formatNumber(tResp.left_t, 3)}, ${formatNumber(tResp.right_t, 3)}]`,
            }}
            highlightKeys={["Total Probability"]}
          />
          <PlotlyChart figure={tResp.figure} />
        </>
      )}

      {mode === "Probability to t" && pResp && (
        <>
          <MetricGrid
            metrics={
              pResp.t_right !== null
                ? {
                    "Left t-Score": pResp.t_left,
                    "Right t-Score": pResp.t_right,
                    df: pResp.df,
                  }
                : {
                    "t-Score": pResp.t_score,
                    df: pResp.df,
                    Region: pResp.shade,
                  }
            }
            highlightKeys={["t-Score", "Left t-Score", "Right t-Score"]}
          />
          <PlotlyChart figure={pResp.figure} />
        </>
      )}
    </div>
  );
}
