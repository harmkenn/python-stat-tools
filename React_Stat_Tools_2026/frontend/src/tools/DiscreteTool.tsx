import { useEffect, useState } from "react";
import {
  apiPost,
  type PlotlyFigure,
  type TablePayload,
  type WorkbookMetadata,
} from "../api/client";
import {
  ErrorBanner,
  NumberInput,
  SectionCard,
  SegmentedTabs,
} from "../components/ControlCard";
import { DataTable } from "../components/DataTable";
import { MetricGrid } from "../components/MetricGrid";
import { PlotlyChart } from "../components/PlotlyChart";
import { getDefaultSheet, SheetPicker } from "../components/SheetPicker";

type DiscreteMode =
  | "Discrete Probability"
  | "Binomial Probability"
  | "Geometric Probability"
  | "Poisson Probability";

interface ExcelDiscreteResp {
  figure: PlotlyFigure;
  summary_table: TablePayload;
  data_table: TablePayload;
}

interface DistResp {
  figure: PlotlyFigure;
  table: TablePayload;
  mean: number;
  std_dev: number;
  highlight_k: number | null;
  p_exact: number;
  p_at_most: number;
  p_at_least: number;
}

export function DiscreteTool({ workbook }: { workbook: WorkbookMetadata }) {
  const [mode, setMode] = useState<DiscreteMode>("Discrete Probability");
  const defaultSheet = getDefaultSheet(workbook, "Discrete", 1);
  const [sheetName, setSheetName] = useState(defaultSheet?.name ?? "");

  // Binomial
  const [binomP, setBinomP] = useState(0.2);
  const [binomN, setBinomN] = useState(8);
  const [binomHits, setBinomHits] = useState(2);

  // Geometric
  const [geoP, setGeoP] = useState(0.2);
  const [geoTries, setGeoTries] = useState(4);

  // Poisson
  const [poisLam, setPoisLam] = useState(2);
  const [poisObs, setPoisObs] = useState(4);

  const [excelResp, setExcelResp] = useState<ExcelDiscreteResp | null>(null);
  const [distResp, setDistResp] = useState<DistResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const def = getDefaultSheet(workbook, "Discrete", 1);
    if (def) setSheetName(def.name);
  }, [workbook.workbook_id]);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    if (mode === "Discrete Probability") {
      if (!sheetName) return;
      apiPost<ExcelDiscreteResp>("/api/discrete/excel", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
      })
        .then((res) => {
          if (!cancelled) setExcelResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    } else {
      const kind =
        mode === "Binomial Probability"
          ? "binomial"
          : mode === "Geometric Probability"
          ? "geometric"
          : "poisson";
      apiPost<DistResp>("/api/discrete/distribution", {
        kind,
        prob: kind === "binomial" ? binomP : geoP,
        trials: Math.max(1, Math.round(binomN)),
        hits: Math.max(0, Math.round(binomHits)),
        tries: Math.max(1, Math.round(geoTries)),
        lam: poisLam,
        observed: Math.max(0, Math.round(poisObs)),
      })
        .then((res) => {
          if (!cancelled) setDistResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [workbook.workbook_id, mode, sheetName, binomP, binomN, binomHits, geoP, geoTries, poisLam, poisObs]);

  return (
    <div className="space-y-5">
      <SectionCard
        title="Distribution Settings"
        right={
          <SegmentedTabs
            options={[
              "Discrete Probability",
              "Binomial Probability",
              "Geometric Probability",
              "Poisson Probability",
            ] as const}
            value={mode}
            onChange={setMode}
          />
        }
      >
        {mode === "Discrete Probability" && (
          <SheetPicker workbook={workbook} sheetName={sheetName} onSheetChange={setSheetName} />
        )}

        {mode === "Binomial Probability" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NumberInput label="Hit Probability (p)" value={binomP} onChange={setBinomP} step={0.05} min={0.001} max={1} />
            <NumberInput label="Tries (n)" value={binomN} onChange={setBinomN} step={1} min={1} max={500} />
            <NumberInput label="Highlight Hits (k)" value={binomHits} onChange={setBinomHits} step={1} min={0} max={binomN} />
          </div>
        )}

        {mode === "Geometric Probability" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NumberInput label="Hit Probability (p)" value={geoP} onChange={setGeoP} step={0.05} min={0.001} max={1} />
            <NumberInput label="Tries (k)" value={geoTries} onChange={setGeoTries} step={1} min={1} max={500} />
          </div>
        )}

        {mode === "Poisson Probability" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <NumberInput label="Expected Hits (λ)" value={poisLam} onChange={setPoisLam} step={0.5} min={0.01} max={200} />
            <NumberInput label="Actual Hits (k)" value={poisObs} onChange={setPoisObs} step={1} min={0} max={500} />
          </div>
        )}
      </SectionCard>

      <ErrorBanner message={error} />

      {mode === "Discrete Probability" ? (
        <>
          <PlotlyChart figure={excelResp?.figure} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <DataTable table={excelResp?.summary_table} title="Mean & Standard Deviation by Type" />
            <DataTable table={excelResp?.data_table} title="Discrete Table" />
          </div>
        </>
      ) : (
        <>
          {distResp && (
            <MetricGrid
              metrics={{
                Mean: distResp.mean,
                "Std Dev": distResp.std_dev,
                [`P(X = ${distResp.highlight_k ?? 0})`]: distResp.p_exact,
                [`P(X ≤ ${distResp.highlight_k ?? 0})`]: distResp.p_at_most,
                [`P(X ≥ ${distResp.highlight_k ?? 0})`]: distResp.p_at_least,
              }}
              highlightKeys={[`P(X = ${distResp.highlight_k ?? 0})`]}
            />
          )}
          <PlotlyChart figure={distResp?.figure} />
          <DataTable table={distResp?.table} title="PMF & CDF Probability Table" digits={6} />
        </>
      )}
    </div>
  );
}
