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

type Mode = "z to Probability" | "Probability to z";
type ShadeRegion = "Left" | "Center" | "Right";

interface ZToProbResp {
  total_probability: number;
  left_z: number;
  right_z: number;
  figure: PlotlyFigure;
}

interface ProbToZResp {
  z_score: number;
  z_left: number;
  z_right: number | null;
  shade: ShadeRegion;
  probability: number;
  figure: PlotlyFigure;
}

export function NormalProbTool() {
  const [mode, setMode] = useState<Mode>("z to Probability");

  // z -> P
  const [leftZ, setLeftZ] = useState(-1);
  const [rightZ, setRightZ] = useState(1);
  const [shadeLeft, setShadeLeft] = useState(false);
  const [shadeCenter, setShadeCenter] = useState(true);
  const [shadeRight, setShadeRight] = useState(false);

  // P -> z
  const [probPct, setProbPct] = useState(40);
  const [shade, setShade] = useState<ShadeRegion>("Left");

  const [zResp, setZResp] = useState<ZToProbResp | null>(null);
  const [pResp, setPResp] = useState<ProbToZResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    if (mode === "z to Probability") {
      apiPost<ZToProbResp>("/api/normal/z-to-prob", {
        left_z: leftZ,
        right_z: rightZ,
        shade_left: shadeLeft,
        shade_center: shadeCenter,
        shade_right: shadeRight,
      })
        .then((res) => {
          if (!cancelled) setZResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    } else {
      apiPost<ProbToZResp>("/api/normal/prob-to-z", {
        probability: probPct,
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
  }, [mode, leftZ, rightZ, shadeLeft, shadeCenter, shadeRight, probPct, shade]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Standard Normal Calculator"
        right={
          <SegmentedTabs
            options={["z to Probability", "Probability to z"] as const}
            value={mode}
            onChange={setMode}
          />
        }
      >
        {mode === "z to Probability" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <NumberInput label="Left z" value={leftZ} onChange={setLeftZ} step={0.1} />
            <FieldLabel label="Shade Regions">
              <div className="mt-1 flex flex-wrap gap-3">
                {[
                  { label: "Left", checked: shadeLeft, toggle: () => setShadeLeft((v) => !v) },
                  { label: "Center", checked: shadeCenter, toggle: () => setShadeCenter((v) => !v) },
                  { label: "Right", checked: shadeRight, toggle: () => setShadeRight((v) => !v) },
                ].map((item) => (
                  <label
                    key={item.label}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700"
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
            <NumberInput label="Right z" value={rightZ} onChange={setRightZ} step={0.1} />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <NumberInput
              label="Probability (%)"
              value={probPct}
              onChange={setProbPct}
              step={1}
              min={0.01}
              max={99.99}
            />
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

      {mode === "z to Probability" && zResp && (
        <>
          <MetricGrid
            metrics={{
              "Total Probability": zResp.total_probability,
              "Percentage": `${formatNumber(zResp.total_probability * 100, 3)}%`,
              "Left z": zResp.left_z,
              "Right z": zResp.right_z,
            }}
            highlightKeys={["Total Probability"]}
          />
          <PlotlyChart figure={zResp.figure} />
        </>
      )}

      {mode === "Probability to z" && pResp && (
        <>
          <MetricGrid
            metrics={
              pResp.z_right !== null
                ? {
                    "Left z-Score": pResp.z_left,
                    "Right z-Score": pResp.z_right,
                    "Shaded Area": `${pResp.probability}%`,
                  }
                : {
                    "z-Score": pResp.z_score,
                    "Shaded Area": `${pResp.probability}%`,
                    Region: pResp.shade,
                  }
            }
            highlightKeys={["z-Score", "Left z-Score", "Right z-Score"]}
          />
          <PlotlyChart figure={pResp.figure} />
        </>
      )}
    </div>
  );
}
