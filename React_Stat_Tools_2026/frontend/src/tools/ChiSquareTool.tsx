import { useEffect, useState } from "react";
import {
  apiPost,
  type PlotlyFigure,
  type TablePayload,
  type WorkbookMetadata,
} from "../api/client";
import {
  DecisionBanner,
  ErrorBanner,
  NumberInput,
  SectionCard,
  SegmentedTabs,
  SelectInput,
} from "../components/ControlCard";
import { DataTable } from "../components/DataTable";
import { MetricGrid } from "../components/MetricGrid";
import { PlotlyChart } from "../components/PlotlyChart";
import { getDefaultSheet, SheetPicker } from "../components/SheetPicker";

type ChiMode = "Chi-Square Test" | "Goodness of Fit";

interface ChiIndepResp {
  observed_table: TablePayload;
  expected_table: TablePayload;
  parts_table: TablePayload;
  metrics: Record<string, string | number>;
  p_value: number;
  reject_null: boolean;
  figure: PlotlyFigure;
}

interface ChiGofResp {
  table: TablePayload;
  metrics: Record<string, string | number>;
  p_value: number;
  reject_null: boolean;
  figure: PlotlyFigure;
}

export function ChiSquareTool({ workbook }: { workbook: WorkbookMetadata }) {
  const [mode, setMode] = useState<ChiMode>("Chi-Square Test");
  const [sheetName, setSheetName] = useState(() => getDefaultSheet(workbook, "Chi", 3)?.name ?? "");
  const [obsCol, setObsCol] = useState("Observed");
  const [ratioCol, setRatioCol] = useState("Ratio");
  const [alpha, setAlpha] = useState(0.05);

  const [indepResp, setIndepResp] = useState<ChiIndepResp | null>(null);
  const [gofResp, setGofResp] = useState<ChiGofResp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const def =
      mode === "Chi-Square Test"
        ? getDefaultSheet(workbook, "Chi", 3)
        : getDefaultSheet(workbook, "GOF", 4);
    if (def) setSheetName(def.name);
  }, [mode, workbook.workbook_id]);

  const sheetInfo = workbook.sheets.find((s) => s.name === sheetName) ?? workbook.sheets[0];

  useEffect(() => {
    if (!sheetInfo || mode !== "Goodness of Fit") return;
    const nums = sheetInfo.numeric_columns;
    setObsCol((prev) => (nums.includes(prev) ? prev : nums.includes("Observed") ? "Observed" : nums[0] ?? ""));
    setRatioCol((prev) => (nums.includes(prev) ? prev : nums.includes("Ratio") ? "Ratio" : nums[1] ?? nums[0] ?? ""));
  }, [sheetInfo?.name, mode, workbook.workbook_id]);

  useEffect(() => {
    if (!sheetName) return;
    let cancelled = false;
    setError(null);

    if (mode === "Chi-Square Test") {
      apiPost<ChiIndepResp>("/api/chisquare/independence", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        alpha,
      })
        .then((res) => {
          if (!cancelled) setIndepResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    } else {
      if (!obsCol || !ratioCol) return;
      apiPost<ChiGofResp>("/api/chisquare/gof", {
        workbook_id: workbook.workbook_id,
        sheet_name: sheetName,
        observed_col: obsCol,
        ratio_col: ratioCol,
        alpha,
      })
        .then((res) => {
          if (!cancelled) setGofResp(res);
        })
        .catch((err: Error) => {
          if (!cancelled) setError(err.message);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [workbook.workbook_id, mode, sheetName, obsCol, ratioCol, alpha]);

  const activeResp = mode === "Chi-Square Test" ? indepResp : gofResp;

  return (
    <div className="space-y-5">
      <SectionCard
        title="Chi-Square Controls"
        right={
          <SegmentedTabs
            options={["Chi-Square Test", "Goodness of Fit"] as const}
            value={mode}
            onChange={setMode}
          />
        }
      >
        <div className="space-y-4">
          <SheetPicker workbook={workbook} sheetName={sheetName} onSheetChange={setSheetName} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <NumberInput label="Alpha (α)" value={alpha} onChange={setAlpha} step={0.01} min={0.001} max={0.49} />
            {mode === "Goodness of Fit" && (
              <>
                <SelectInput label="Observed Column" value={obsCol} options={sheetInfo?.numeric_columns ?? []} onChange={setObsCol} />
                <SelectInput label="Expected Ratio Column" value={ratioCol} options={sheetInfo?.numeric_columns ?? []} onChange={setRatioCol} />
              </>
            )}
          </div>
        </div>
      </SectionCard>

      <ErrorBanner message={error} />

      {activeResp && (
        <>
          <DecisionBanner pValue={activeResp.p_value} alpha={alpha} rejectNull={activeResp.reject_null} />
          <MetricGrid metrics={activeResp.metrics} />
          <PlotlyChart figure={activeResp.figure} />
        </>
      )}

      {mode === "Chi-Square Test" && indepResp && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <DataTable table={indepResp.observed_table} title="Observed Counts (with Totals)" />
          <DataTable table={indepResp.expected_table} title="Expected Counts" />
          <DataTable table={indepResp.parts_table} title="Chi-Square Contributions (O-E)²/E" />
        </div>
      )}

      {mode === "Goodness of Fit" && gofResp && (
        <DataTable table={gofResp.table} title="Goodness of Fit Breakdown" />
      )}
    </div>
  );
}
